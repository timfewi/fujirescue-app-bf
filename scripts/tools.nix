# Use the project release even when nixpkgs ships a different Bun.
let
  pkgs = (builtins.getFlake "nixpkgs").legacyPackages.${builtins.currentSystem};
  package = builtins.fromJSON (builtins.readFile ../package.json);
  version = pkgs.lib.removePrefix "bun@" package.packageManager;
  arch = if pkgs.stdenv.hostPlatform.isx86_64 then "x64-baseline" else "aarch64";
  archive = "bun-linux-${arch}.zip";
  hashes = pkgs.lib.splitString "\n" (builtins.readFile ./bun-${version}.sha256);
  checksum = pkgs.lib.findFirst (pkgs.lib.hasSuffix "  ${archive}") null hashes;
  bun = pkgs.bun.overrideAttrs {
    inherit version;
    src = pkgs.fetchurl {
      url = "https://github.com/oven-sh/bun/releases/download/bun-v${version}/${archive}";
      sha256 = builtins.substring 0 64 checksum;
    };
  };
in
pkgs.buildEnv {
  name = "fuji-tools";
  paths = [ bun pkgs.uv pkgs.python313 pkgs.ruff ];
  pathsToLink = [ "/bin" ];
}
