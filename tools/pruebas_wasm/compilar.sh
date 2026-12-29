#!/bin/sh
# Compila nucleos.rs a WebAssembly. Uso: sh compilar.sh <salida.wasm>   (requiere: rustup target add wasm32-unknown-unknown)
exec rustc --edition 2021 --crate-type cdylib --target wasm32-unknown-unknown -C opt-level=3 -C lto=fat -C panic=abort -C strip=symbols -C target-feature=+simd128 -o "$1" "$(dirname "$0")/nucleos.rs"
