#![windows_subsystem = "windows"]
use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{ChildStdin, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
};
use tauri::{Manager, State};
struct Core(Mutex<ChildStdin>, Arc<Mutex<String>>);

#[tauri::command]
fn exchange(core: State<Core>, cmd: Option<serde_json::Value>) -> Result<String, String> {
    if let Some(c) = cmd {
        writeln!(core.0.lock().unwrap(), "{}", c).map_err(|e| e.to_string())?;
    }
    Ok(core.1.lock().unwrap().clone())
}

#[tauri::command]
fn mini(window: tauri::WebviewWindow, on: bool) -> Result<(), String> {
    let size = if on { (370., 204.) } else { (1250., 820.) };
    window
        .set_min_size(Some(tauri::LogicalSize::new(
            if on { 360. } else { 960. },
            if on { 195. } else { 670. },
        )))
        .map_err(|e| e.to_string())?;
    window
        .set_size(tauri::LogicalSize::new(size.0, size.1))
        .map_err(|e| e.to_string())?;
    window.set_always_on_top(on).map_err(|e| e.to_string())?;
    if !on {
        let _ = window.center();
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let exe = std::env::current_exe()?;
            let dir = exe.parent().unwrap();
            let root = if dir.join("backend/core.py").is_file() {
                dir
            } else if dir.ends_with("src-tauri/target/debug")
                || dir.ends_with("src-tauri/target/release")
            {
                dir.ancestors().nth(3).unwrap()
            } else {
                return Err("backend/core.py missing".into());
            };
            let interpreter = if root.join("runtime/python.exe").is_file() {
                root.join("runtime/python.exe")
            } else {
                root.join(".venv/Scripts/python.exe")
            };
            let mut child = Command::new(interpreter)
                .args(["-E", "-s", "-B", "-X", "utf8", "-u", "core.py"])
                .current_dir(root.join("backend"))
                .creation_flags(0x08000000)
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()?;
            let input = child.stdin.take().unwrap();
            let out = child.stdout.take().unwrap();
            let state = Arc::new(Mutex::new(String::new()));
            app.manage(Core(Mutex::new(input), state.clone()));
            thread::spawn(move || {
                for line in BufReader::new(out).lines().map_while(Result::ok) {
                    if line.starts_with('{') {
                        *state.lock().unwrap() = line;
                    }
                }
                let _ = child.wait();
                *state.lock().unwrap() = "offline".into();
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![exchange, mini])
        .run(tauri::generate_context!())
        .expect("GeoPilot");
}
