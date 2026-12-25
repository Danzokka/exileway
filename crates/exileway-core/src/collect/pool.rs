use crate::collect::Progress;
use crate::{Error, Result, Root};
use exileway_pob::{single, Engine, Rejection};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, PoisonError};
use std::thread;

/// Results by job name.
#[derive(Debug, Default)]
pub(crate) struct Results(HashMap<String, Value>);

impl Results {
    /// The result, even if the engine refused the job.
    pub(crate) fn get(&self, name: &str) -> Option<&Value> {
        self.0.get(name)
    }

    /// The result of a job that has to work.
    pub(crate) fn need(&self, name: &str) -> Result<&Value> {
        let result = self.0.get(name).ok_or_else(|| Error::MissingResult(name.into()))?;
        match Rejection::from_result(result) {
            Some(rejection) => Err(exileway_pob::Error::Rejected(rejection).into()),
            None => Ok(result),
        }
    }

    /// Accepted results with their names.
    pub(crate) fn into_accepted(self) -> impl Iterator<Item = (String, Value)> {
        self.0.into_iter().filter(|(_, r)| r["error"].is_null())
    }
}

/// Engines in parallel, each one with all of Path of Building in memory (about 500 MB).
#[derive(Debug)]
pub(crate) struct Pool {
    engines: Vec<Engine>,
    build: PathBuf,
    /// Posição da skill principal, que a pessoa pode trocar no app.
    main: usize,
}

impl Pool {
    pub(crate) fn start(root: &Root, build: &Path, main: usize) -> Result<Self> {
        let size = thread::available_parallelism().map_or(1, |n| n.get() / 2).clamp(1, 4);
        let engines = thread::scope(|s| {
            let starting: Vec<_> = (0..size).map(|_| s.spawn(|| Engine::start(root.as_path()))).collect();
            starting.into_iter().map(|t| Ok(t.join().map_err(|_| Error::EngineCrashed)??)).collect::<Result<_>>()
        })?;
        Ok(Pool { engines, build: build.into(), main })
    }

    pub(crate) fn ask(&mut self, mut request: Value) -> Result<Value> {
        request["main"] = json!(self.main);
        Ok(single(self.engines[0].ask(&self.build, request)?)?)
    }

    pub(crate) fn run_one(&mut self, job: Value) -> Result<Value> {
        let name = job["name"].as_str().unwrap_or_default().to_string();
        self.run(&[job], &|_, _| {})?.need(&name).cloned()
    }

    pub(crate) fn run(&mut self, jobs: &[Value], progress: Progress<'_>) -> Result<Results> {
        let (next, done) = (AtomicUsize::new(0), AtomicUsize::new(0));
        let results = Mutex::new(HashMap::with_capacity(jobs.len()));
        let (build, main) = (&self.build, self.main);
        let work = |engine: &mut Engine| -> Result<()> {
            while let Some(job) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) {
                for result in engine.ask(build, json!({ "main": main, "jobs": [job] }))? {
                    let name = result["name"].as_str().unwrap_or_default().to_string();
                    results.lock().unwrap_or_else(PoisonError::into_inner).insert(name, result);
                }
                progress(done.fetch_add(1, Ordering::Relaxed) + 1, jobs.len());
            }
            Ok(())
        };
        thread::scope(|s| {
            let running: Vec<_> = self.engines.iter_mut().map(|engine| s.spawn(|| work(engine))).collect();
            running.into_iter().try_for_each(|t| t.join().map_err(|_| Error::EngineCrashed)?)
        })?;
        Ok(Results(results.into_inner().unwrap_or_else(PoisonError::into_inner)))
    }
}
