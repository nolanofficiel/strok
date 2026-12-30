fn main() {
    // Intègre l'icône dans l'exécutable Windows (si rc.exe est disponible).
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("installer/icon.ico");
        if let Err(e) = res.compile() {
            println!("cargo:warning=icone non integree: {e}");
        }
    }
}
