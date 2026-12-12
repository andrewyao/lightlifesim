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

impl<T> Files<T> {
    pub fn map<U>(self, mut f: impl FnMut(T) -> U) -> Files<U> {
        Files {
            figures: f(self.figures),
            beasts: f(self.beasts),
        }
    }
}

/// Where the web client fetches each asset, relative to the page.
pub const URLS: Files<&str> = Files {
    figures: env!("LIGHTSEEK_URL_FIGURES"),
    beasts: env!("LIGHTSEEK_URL_BEASTS"),
};

/// Parses the assets into lightrender, once.
pub fn install(files: Files<&[u8]>) -> Result<Installed, BadAsset> {
    assets::install(Assets {
        figures: files.figures,
        beasts: files.beasts,
        models: &[],
        info: &[],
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
