#!/usr/bin/env bash
# Gera target/windows/poe2-lab-setup.exe no Linux: cargo-xwin, mingw-w64, nsis e rsync. Nenhum dado pessoal entra.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=target/windows STAGE=target/windows/stage MINGW=x86_64-w64-mingw32-
TRIPLE=x86_64-pc-windows-msvc

cargo xwin build --release --locked --target $TRIPLE -p poe2lab-app -p poe2lab

# cópia à parte: compilar em vendor/luajit trocaria o binário do Linux
if [ ! -f $OUT/luajit/src/luajit.exe ]; then
  mkdir -p $OUT && rsync -a --delete --exclude .git vendor/luajit/ $OUT/luajit/
  make -C $OUT/luajit clean >/dev/null
  make -C $OUT/luajit -j"$(nproc)" HOST_CC=gcc CROSS=$MINGW TARGET_SYS=Windows >/dev/null
fi
${MINGW}gcc -O2 -s -shared -static-libgcc -I$OUT/luajit/src vendor/luautf8/lutf8lib.c $OUT/luajit/src/lua51.dll -o $OUT/lua-utf8.dll

rm -rf $STAGE
mkdir -p $STAGE/{engine,design,vendor/luajit/src,vendor/pob/runtime}
cp LICENSE THIRD_PARTY.md $STAGE/
cp target/$TRIPLE/release/poe2lab-app.exe $STAGE/poe2-lab.exe
cp target/$TRIPLE/release/poe2lab.exe $STAGE/
cp engine/calc.lua $STAGE/engine/
cp design/{tree,notes}.json $STAGE/design/
cp $OUT/luajit/src/{luajit.exe,lua51.dll} $STAGE/vendor/luajit/src/
cp vendor/luajit/COPYRIGHT $STAGE/vendor/luajit/
cp $OUT/lua-utf8.dll $STAGE/vendor/
cp vendor/pob/LICENSE* $STAGE/vendor/pob/
cp -r vendor/pob/runtime/lua $STAGE/vendor/pob/runtime/
rsync -a --exclude /src/Export --exclude '/src/TreeData/0_*' vendor/pob/src $STAGE/vendor/pob/

VERSION=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
makensis -V2 -DVERSION="$VERSION" -DSTAGE="$PWD/$STAGE" -DICON="$PWD/app/src-tauri/icons/icon.ico" \
  -DOUTFILE="$PWD/$OUT/poe2-lab-setup.exe" app/windows/installer.nsi
