//! LifeSim's people and animals, which it installs into lightrender before
//! it draws. Native builds embed them. The web client fetches them apart
//! from the wasm, so its first page shows before they arrive, and
//! `install`s them before it makes a `Gpu`. LifeSim places no models.

use lightrender::assets::{self, Assets, Installed};
use lightrender::figure::BadAsset;

/// One of each asset.
#[derive(Clone, Copy, Debug)]
pub struct Files<T> {
    pub figures: T,
    pub beasts: T,
}

/// Where the web client fetches each asset, relative to the page.
pub const URLS: Files<&str> = Files {
    figures: env!("LIGHTSEEK_URL_FIGURES"),
    beasts: env!("LIGHTSEEK_URL_BEASTS"),
};

/// The web client's downloads, in `ready`'s order.
#[cfg(target_arch = "wasm32")]
const ORDER: [&str; 2] = [URLS.figures, URLS.beasts];

/// Starts the web client's downloads, as the page opens.
#[cfg(target_arch = "wasm32")]
pub fn fetch() {
    lightrender::web::start(&ORDER);
}

/// The fetched assets, installed: what a web `Gpu` waits on.
#[cfg(target_arch = "wasm32")]
pub async fn ready() -> Result<Installed, lightrender::web::LoadError> {
    lightrender::web::ready(ORDER, |[figures, beasts]| {
        install(Files { figures, beasts })
    })
    .await
}

/// Parses the assets into lightrender, once.
pub fn install(files: Files<&[u8]>) -> Result<Installed, BadAsset> {
    assets::install(Assets {
        figures: files.figures,
        beasts: files.beasts,
        models: &[],
        info: &[],
        surfaces: None,
    })
}

#[cfg(not(target_arch = "wasm32"))]
pub const EMBEDDED: Files<&[u8]> = Files {
    figures: include_bytes!(env!("LIGHTSEEK_FIGURES")),
    beasts: include_bytes!("../assets/beasts.bin"),
};

/// The embedded assets, installed on the first call. Native code calls
/// this before it draws or asks after a figure.
#[cfg(not(target_arch = "wasm32"))]
pub fn installed() -> Installed {
    install(EMBEDDED).expect("the embedded assets parse: `the_embedded_assets_install` checks them")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_embedded_assets_install() {
        install(EMBEDDED).unwrap();
    }
}
