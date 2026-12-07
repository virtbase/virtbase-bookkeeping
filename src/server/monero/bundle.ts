import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

export const MONERO_VERSION = "0.18.5.5";
export const WALLET_RPC_ASSET = "monero-wallet-rpc.asset";

export interface MoneroPlatform {
  archive: string;
  archiveSha256: string;
  walletRpcSha256: string;
}

export const MONERO_PLATFORMS: Record<string, MoneroPlatform> = {
  "linux-x64": {
    archive: "monero-linux-x64",
    archiveSha256:
      "143522112e46ff2a878e96986302da732fa51a34411e4a3a75e75c3775f82978",
    walletRpcSha256:
      "ddc1d838d21dbcfce1a6c8f5a8c496f7d83544df27fddd424079972d5468a429",
  },
  "linux-arm64": {
    archive: "monero-linux-armv8",
    archiveSha256:
      "c306baca2b9d7aba723ce8091f88439cb521000b7c330704fff48cacb91da47b",
    walletRpcSha256:
      "10d9e168e1077eba12ec5fa1457dfc7df6b752a715c467092b26f89ee8b4d966",
  },
  "darwin-arm64": {
    archive: "monero-mac-armv8",
    archiveSha256:
      "4a485d50ffe30bcf1db92e841c554b00ef2a1eec5b134eacec5281aff00bf16c",
    walletRpcSha256:
      "de9d80fac91f1a16f819e5fc9dcd042480b3a20a934aca498b21027f0c2d9197",
  },
};

export function moneroPlatformKey(
  platform: string = process.platform,
  arch: string = process.arch,
): string {
  return `${platform}-${arch}`;
}

export function moneroPlatform(key = moneroPlatformKey()): MoneroPlatform {
  const entry = MONERO_PLATFORMS[key];
  if (!entry) {
    throw new Error(`Monero wird auf ${key} nicht unterstützt.`);
  }
  return entry;
}

export function moneroArchiveUrl(key: string): string {
  const { archive } = moneroPlatform(key);
  return `https://downloads.getmonero.org/cli/${archive}-v${MONERO_VERSION}.tar.bz2`;
}

function sha256(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

async function bundledBytes(): Promise<Uint8Array | null> {
  const embedded = Bun.embeddedFiles.find((file) =>
    (file as Blob & { name?: string }).name?.endsWith(WALLET_RPC_ASSET),
  );
  if (embedded) {
    return new Uint8Array(await embedded.arrayBuffer());
  }
  const vendored = join(
    import.meta.dir,
    "../../../vendor/monero",
    moneroPlatformKey(),
    "monero-wallet-rpc",
  );
  return existsSync(vendored) ? readFileSync(vendored) : null;
}

export async function ensureWalletRpc(binDir: string): Promise<string> {
  const { walletRpcSha256 } = moneroPlatform();
  const target = join(binDir, `monero-wallet-rpc-${MONERO_VERSION}`);
  if (existsSync(target) && sha256(readFileSync(target)) === walletRpcSha256) {
    return target;
  }
  const bytes = await bundledBytes();
  if (!bytes) {
    throw new Error(
      "Das Monero-Programm fehlt. Starte die App mit bun run start oder baue sie mit bun run compile.",
    );
  }
  if (sha256(bytes) !== walletRpcSha256) {
    throw new Error("Das Monero-Programm ist beschädigt oder wurde verändert.");
  }
  mkdirSync(binDir, { recursive: true, mode: 0o700 });
  rmSync(target, { force: true });
  writeFileSync(target, bytes, { mode: 0o700 });
  chmodSync(target, 0o700);
  return target;
}
