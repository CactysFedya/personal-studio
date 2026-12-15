use std::{io::{BufRead, BufReader}, process::{Child,Command,Stdio},sync::Mutex};
use tauri::Manager;

struct Service {
    connection: String,
    process: Mutex<Child>,
}

#[tauri::command]
fn connection(state: tauri::State<Service>) -> String {
    state.connection.clone()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![connection])
        .setup(|app| {
            let folder = app.path().app_data_dir()?;
            std::fs::create_dir_all(&folder)?;
            let exe = std::env::current_exe()?.with_file_name(
                if cfg!(windows) { "studio-api.exe" } else { "studio-api" }
            );
            let mut command = Command::new(exe);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                command.creation_flags(0x08000000);
            }
            let mut child = command.arg(folder).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn()?;
            let mut info = String::new();
            BufReader::new(child.stdout.take().unwrap()).read_line(&mut info)?;
            if info.split_whitespace().count()!=2 {
                return Err("Personal Studio API startup failed".into());
            }
            app.manage(Service{connection:info.trim().to_owned(),process:Mutex::new(child)});
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Personal Studio startup failed")
        .run(|handle,event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(service)=handle.try_state::<Service>() {
                    if let Ok(mut child)=service.process.lock() {
                        drop(child.stdin.take());
                        for _ in 0..40 {
                            if matches!(child.try_wait(),Ok(Some(_))) {return;}
                            std::thread::sleep(std::time::Duration::from_millis(50));
                        }
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                }
            }
        });
}
