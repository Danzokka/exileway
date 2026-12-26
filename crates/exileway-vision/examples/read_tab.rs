//! Prints what is read from a picture, with the icons of a folder.
use exileway_vision::{read, Icon};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let image = image::open(&args[0]).expect("picture").to_rgb8();
    let mut files: Vec<_> = std::fs::read_dir(&args[1]).expect("icons").map(|f| f.expect("icon").path()).collect();
    files.sort();
    let decode = |f: &std::path::PathBuf| image::load_from_memory(&std::fs::read(f).ok()?).ok();
    let (files, icons): (Vec<_>, Vec<_>) = files.iter().filter_map(|f| Some((f, Icon::new(&decode(f)?.to_rgba8(), grades(f))))).unzip();
    let start = std::time::Instant::now();
    let found = read(&image, &icons);
    println!("{} squares in {:?}", found.len(), start.elapsed());
    for s in found {
        let name = s.icon.map_or("?".into(), |i| files[i].file_stem().expect("name").to_string_lossy().into_owned());
        println!(
            "{:4} {:4} {:>5}{} grade {:?}{} {}{} {:.2} {:.2}",
            s.area.x,
            s.area.y,
            s.amount.map_or("-".into(), |a| a.to_string()),
            if s.is_amount_clear { " " } else { "?" },
            s.grade,
            if s.is_grade_clear { "" } else { "~" },
            name,
            if s.is_clear { "" } else { " ?" },
            s.scores.0,
            s.scores.1
        );
    }
}

fn grades(file: &std::path::Path) -> Vec<u32> {
    let name = file.to_string_lossy();
    let tiered = ["Transmutation.webp", "Augmentation.webp", "Regal Orb", "Exalted Orb", "Chaos Orb"].iter().any(|n| name.contains(n));
    if name.contains("(Level") || name.contains("Level ") {
        (1..=20).collect()
    } else if tiered {
        vec![2, 3]
    } else {
        Vec::new()
    }
}
