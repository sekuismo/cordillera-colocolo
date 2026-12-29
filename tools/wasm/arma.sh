#!/bin/sh
# Arma src/dem2.wasm. Necesita rustc y: rustup target add wasm32-unknown-unknown
cd "$(dirname "$0")/../.." && rustc --edition 2021 --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C panic=abort -C strip=symbols -C debuginfo=0 -C link-arg=--export=__heap_base -o src/dem2.wasm tools/wasm/dem2.rs
