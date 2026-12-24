#!/usr/bin/env bash
# Downloads the tested versions of Path of Building, LuaJIT and luautf8 into vendor/ and builds the Linux engine.
set -euo pipefail
cd "$(dirname "$0")/.."
POB=3d6df1a6600976d50131baa5698e606f31e51db5
LUAJIT=b82d612fe6d4d9901e63cb9fb9d7ddd201b03180
LUAUTF8=a845c5b7f89995b7e1f10e34608fd2fa37ea9d87

fetch() { # folder, repository, commit, sparse-checkout patterns
  local dir=vendor/$1 url=https://github.com/$2 commit=$3
  shift 3
  [ -d "$dir" ] && return
  git init -q "$dir"
  git -C "$dir" remote add origin "$url"
  if [ $# -gt 0 ]; then git -C "$dir" sparse-checkout set --no-cone "$@"; fi
  git -C "$dir" fetch -q --depth 1 --filter=blob:none origin "$commit"
  git -C "$dir" -c advice.detachedHead=false checkout -q FETCH_HEAD
}

mkdir -p vendor
fetch pob PathOfBuildingCommunity/PathOfBuilding-PoE2 $POB '/LICENSE*' '/runtime/lua/' '/src/' '!/src/Export/' '!/src/TreeData/0_*'
fetch luajit LuaJIT/LuaJIT $LUAJIT
fetch luautf8 starwing/luautf8 $LUAUTF8

[ -x vendor/luajit/src/luajit ] || make -C vendor/luajit -j"$(nproc)" >/dev/null
[ -f vendor/lua-utf8.so ] || gcc -O2 -shared -fPIC -Ivendor/luajit/src vendor/luautf8/lutf8lib.c -o vendor/lua-utf8.so
