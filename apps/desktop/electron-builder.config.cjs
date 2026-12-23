// @ts-check
// Sem chaves no ambiente sai uma versão de teste (Mac com assinatura ad hoc, Windows sem
// assinatura). Com as chaves, a mesma configuração assina. Ver docs/app-desktop.md.

const env = process.env;
const has = (...names) => names.every((name) => Boolean(env[name]));

const signMac = has("CSC_LINK", "CSC_KEY_PASSWORD");
const notarizeMac = signMac && has("APPLE_ID", "APPLE_APP_SPECIFIC_PASSWORD", "APPLE_TEAM_ID");
const signWindows = has(
  "AZURE_TENANT_ID",
  "AZURE_CLIENT_ID",
  "AZURE_CLIENT_SECRET",
  "OTTO_AZURE_ENDPOINT",
  "OTTO_AZURE_ACCOUNT",
  "OTTO_AZURE_PROFILE",
  "OTTO_WINDOWS_PUBLISHER",
);

/** @type {import("electron-builder").Configuration} */
module.exports = {
  appId: "app.useotto.desktop",
  productName: "Otto",
  directories: { output: "dist/release", buildResources: "assets" },
  // As imagens já vão dentro de dist/main.js; o aplicativo não tem dependências em execução.
  files: ["dist/main.js", "package.json"],
  // As licenças do Electron e do Chromium o electron-builder já mantém no pacote.
  extraResources: [{ from: "../../LICENSE", to: "LICENSE.otto.txt" }],
  publish: null,
  // `otto://` no Info.plist do Mac (volta do navegador). O instalador do Windows ignora esta opção:
  // lá o próprio aplicativo registra o esquema ao abrir.
  protocols: [{ name: "Otto", schemes: ["otto"], role: "Viewer" }],
  // Aplicados no binário antes da assinatura.
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
    // Ligar junto com a assinatura real: com ad hoc o Mac pede as Chaves a cada atualização.
    enableCookieEncryption: false,
  },
  mac: {
    target: "dmg",
    category: "public.app-category.productivity",
    // "-" é a assinatura ad hoc; o hardened runtime só faz sentido com certificado de verdade.
    ...(signMac ? {} : { identity: "-" }),
    hardenedRuntime: signMac,
    notarize: notarizeMac,
    extendInfo: { CFBundleLocalizations: ["en", "pt-BR", "es"] },
  },
  dmg: {
    artifactName: "Otto-mac-${arch}.dmg",
    writeUpdateInfo: false,
  },
  win: {
    target: [{ target: "nsis", arch: ["x64"] }],
    ...(signWindows
      ? {
          azureSignOptions: {
            publisherName: env.OTTO_WINDOWS_PUBLISHER ?? "",
            endpoint: env.OTTO_AZURE_ENDPOINT ?? "",
            codeSigningAccountName: env.OTTO_AZURE_ACCOUNT ?? "",
            certificateProfileName: env.OTTO_AZURE_PROFILE ?? "",
          },
        }
      : {}),
  },
  nsis: {
    artifactName: "Otto-windows-x64.exe",
    oneClick: true,
    perMachine: false,
    shortcutName: "Otto",
    differentialPackage: false,
    deleteAppDataOnUninstall: false,
  },
};
