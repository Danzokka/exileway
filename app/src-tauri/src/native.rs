//! O que o app pede direto ao Windows: uma cópia só, abrir com o sistema, avisar, o idioma e saber se o jogo está aberto.

pub(crate) use system::{first_copy, game_running, show_notice, speaks_portuguese, start_with_system, Calls};

/// O nome é igual no Path of Exile 1 e no 2, na Steam e no cliente próprio.
// shortcut: abrir o Path of Exile 1 também conta; separar pela janela se isso incomodar alguém.
#[cfg(any(windows, test))]
fn is_game(program: &str) -> bool {
    let program = program.to_ascii_lowercase();
    program.starts_with("pathofexile") && program.ends_with(".exe")
}

#[cfg(windows)]
#[allow(unsafe_code)]
mod system {
    use std::io::{Error, Result};
    use std::ptr;
    use windows::core::{h, HSTRING};
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::Foundation::TypedEventHandler;
    use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, ERROR_FILE_NOT_FOUND, ERROR_SUCCESS, HANDLE, INVALID_HANDLE_VALUE, WAIT_OBJECT_0,
    };
    use windows_sys::Win32::Globalization::GetUserDefaultUILanguage;
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::Registry::{RegDeleteKeyValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ};
    use windows_sys::Win32::System::Threading::{CreateEventW, SetEvent, WaitForSingleObject, INFINITE};
    use windows_sys::Win32::UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY};

    const APP: &str = "ExileWay";
    const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    /// Nome do app para as notificações; o desinstalador apaga a chave dele.
    const NOTICES: &str = "dev.exileway.app";

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain([0]).collect()
    }

    /// Sinal que as outras cópias mandam para a primeira.
    #[derive(Debug)]
    pub(crate) struct Calls(HANDLE);

    // SAFETY: um handle de evento vale em qualquer thread do processo.
    unsafe impl Send for Calls {}

    impl Calls {
        /// Espera outra cópia ser aberta; falso quando não dá para esperar.
        pub(crate) fn wait(&self) -> bool {
            // SAFETY: o handle fica aberto até o processo terminar; um handle nulo só devolve erro.
            unsafe { WaitForSingleObject(self.0, INFINITE) == WAIT_OBJECT_0 }
        }
    }

    /// Nada quando já há uma cópia aberta; `call` pede a ela que mostre a janela.
    pub(crate) fn first_copy(call: bool) -> Option<Calls> {
        let name = wide(&format!(r"Local\{APP}"));
        // SAFETY: o nome termina em zero e vive até o fim da chamada.
        let (event, error) = unsafe { (CreateEventW(ptr::null(), 0, 0, name.as_ptr()), GetLastError()) };
        if event.is_null() || error != ERROR_ALREADY_EXISTS {
            return Some(Calls(event));
        }
        if call {
            // SAFETY: o handle acabou de ser aberto. Só quem está na frente pode ceder a frente para a outra cópia.
            unsafe {
                AllowSetForegroundWindow(ASFW_ANY);
                SetEvent(event);
            }
        }
        None
    }

    /// Procura o jogo pelo nome na lista de programas abertos, sem abrir nenhum deles; nada quando a lista falha.
    pub(crate) fn game_running() -> Option<bool> {
        // SAFETY: a estrutura diz o próprio tamanho, vive até o fim, e o handle é fechado uma vez.
        unsafe {
            let list = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if list == INVALID_HANDLE_VALUE {
                return None;
            }
            let mut program = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
            let mut more = Process32FirstW(list, &mut program) != 0;
            let mut found = false;
            while more && !found {
                let len = program.szExeFile.iter().position(|c| *c == 0).unwrap_or(program.szExeFile.len());
                found = super::is_game(&String::from_utf16_lossy(&program.szExeFile[..len]));
                more = Process32NextW(list, &mut program) != 0;
            }
            CloseHandle(list);
            Some(found)
        }
    }

    /// Se o Windows desta pessoa está em português, de qualquer país.
    pub(crate) fn speaks_portuguese() -> bool {
        // Os 10 bits de baixo são o idioma, e o resto é o país.
        const PRIMARY: u16 = 0x3ff;
        const PORTUGUESE: u16 = 0x16;
        // SAFETY: a chamada não recebe nada e não falha.
        unsafe { GetUserDefaultUILanguage() & PRIMARY == PORTUGUESE }
    }

    /// Liga ou desliga a abertura junto com o Windows, só para esta pessoa.
    pub(crate) fn start_with_system(command: Option<&str>) -> Result<()> {
        if let Some(command) = command {
            return write_text(RUN, APP, command);
        }
        let (key, name) = (wide(RUN), wide(APP));
        // SAFETY: os textos terminam em zero e vivem até o fim da chamada.
        match unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr()) } {
            ERROR_SUCCESS | ERROR_FILE_NOT_FOUND => Ok(()),
            code => Err(Error::from_raw_os_error(code as i32)),
        }
    }

    fn write_text(key: &str, name: &str, text: &str) -> Result<()> {
        let (key, name, text) = (wide(key), wide(name), wide(text));
        let bytes = size_of_val(&text[..]) as u32;
        // SAFETY: os textos terminam em zero e vivem até o fim da chamada; o tamanho é o do texto, em bytes.
        match unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr(), REG_SZ, text.as_ptr().cast(), bytes) } {
            ERROR_SUCCESS => Ok(()),
            code => Err(Error::from_raw_os_error(code as i32)),
        }
    }

    /// Mostra uma notificação muda, que não tira o foco de ninguém. Outra com a mesma etiqueta fica no lugar dela.
    pub(crate) fn show_notice(tag: &str, text: &str, clicked: impl Fn() + Send + 'static) -> Result<()> {
        // Sem um nome registrado, o Windows descarta a notificação de um programa comum.
        write_text(&format!(r"Software\Classes\AppUserModelId\{NOTICES}"), "DisplayName", APP)?;
        let show = || -> windows::core::Result<()> {
            let page = XmlDocument::new()?;
            // O som é do app, porque o do Windows não deixa escolher o volume.
            page.LoadXml(h!(
                r#"<toast><visual><binding template="ToastGeneric"><text/></binding></visual><audio silent="true"/></toast>"#
            ))?;
            page.SelectSingleNode(h!("//text"))?.SetInnerText(&HSTRING::from(text))?;
            let toast = ToastNotification::CreateToastNotification(&page)?;
            toast.SetTag(&HSTRING::from(tag))?;
            toast.Activated(&TypedEventHandler::new(move |_, _| {
                clicked();
                Ok(())
            }))?;
            ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(NOTICES))?.Show(&toast)
        };
        show().map_err(Error::from)
    }
}

#[cfg(not(windows))]
mod system {
    use std::io::Result;

    #[derive(Debug)]
    pub(crate) struct Calls;

    impl Calls {
        pub(crate) fn wait(&self) -> bool {
            false
        }
    }

    pub(crate) fn first_copy(_: bool) -> Option<Calls> {
        Some(Calls)
    }

    pub(crate) fn game_running() -> Option<bool> {
        None
    }

    pub(crate) fn speaks_portuguese() -> bool {
        std::env::var("LANG").is_ok_and(|lang| lang.starts_with("pt"))
    }

    pub(crate) fn start_with_system(_: Option<&str>) -> Result<()> {
        Ok(())
    }

    /// Fora do Windows o aviso só fica na lista do app.
    pub(crate) fn show_notice(_: &str, _: &str, _: impl Fn() + Send + 'static) -> Result<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_game_by_its_name() {
        assert!(["PathOfExileSteam.exe", "PathOfExile.exe", "PathOfExile_x64.exe"].into_iter().all(is_game));
        assert!(!["Path of Building-PoE2.exe", "ExileWay.exe", "PathOfExile.txt", ""].into_iter().any(is_game));
    }
}
