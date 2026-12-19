import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

type ModelCard = Record<string, any> & { id: string; providerId: string };
type ProviderCard = Record<string, any> & { id: string };

const excludedProviders = new Set(["lobehub", "chatgpt"]);

export async function fetchModelBankCatalog() {
  const cwd = await mkdtemp(join(tmpdir(), "aidy-model-bank-"));
  try {
    await Bun.write(join(cwd, "package.json"), "{}");
    const install = Bun.spawn(
      [
        process.execPath,
        "install",
        "--no-cache",
        "--no-save",
        "--ignore-scripts",
        "model-bank@latest",
      ],
      { cwd, stdout: "inherit", stderr: "inherit" },
    );
    const exitCode = await install.exited;
    if (exitCode !== 0) {
      throw new Error(`Failed to install model-bank (Bun exited with code ${exitCode})`);
    }

    const [{ LOBE_DEFAULT_MODEL_LIST }, { getDefaultModelProviderList }, { version }] =
      await Promise.all([
        import(Bun.resolveSync("model-bank", cwd)),
        import(Bun.resolveSync("model-bank/modelProviders", cwd)),
        Bun.file(join(cwd, "node_modules/model-bank/package.json")).json(),
      ]);

    const providerList = getDefaultModelProviderList?.();
    if (!Array.isArray(providerList) || providerList.length === 0) {
      throw new Error(`model-bank@${version}: missing or empty default provider list`);
    }
    if (!Array.isArray(LOBE_DEFAULT_MODEL_LIST) || LOBE_DEFAULT_MODEL_LIST.length === 0) {
      throw new Error(`model-bank@${version}: missing or empty default model list`);
    }

    // LobeHub is self-referential; ChatGPT duplicates our manual openai-codex provider.
    const providers = Object.fromEntries(
      (providerList as ProviderCard[])
        .filter(({ id }) => !excludedProviders.has(id))
        .map((provider) => [provider.id, provider]),
    );
    const models: Record<string, ModelCard[]> = Object.create(null);
    for (const model of LOBE_DEFAULT_MODEL_LIST as ModelCard[]) {
      if (!excludedProviders.has(model.providerId)) {
        (models[model.providerId] ??= []).push(model);
      }
    }

    return {
      providers,
      models,
      meta: {
        version: version as string,
        providerCount: Object.keys(providers).length,
        modelCount: Object.values(models).reduce((sum, cards) => sum + cards.length, 0),
      },
    };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
