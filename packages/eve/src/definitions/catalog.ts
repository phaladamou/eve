import type { OfferedCatalogTools } from "#context/keys.js";
import { catalogReach, catalogTools } from "#execution/catalog/catalog-tools.js";
import { catalogAnnouncements } from "#execution/catalog/listing.js";
import { buildStepCatalog, type Callable, callableOf } from "#execution/catalog/step-catalog.js";
import {
  changedSkillAnnouncements,
  dynamicSkillAnnouncements,
} from "#execution/skills/instructions.js";
import { cachedSlot } from "./cached-slot.js";
import type { HarnessLayer, InternalLayerRun } from "./harness/stack.js";
import { modelSkillRootOf } from "./skills.js";

const SPEC = { id: "eve.catalog", label: "eve's catalog tools" };

export const catalogLayer: HarnessLayer = {
  ...SPEC,
  resolveTools: async (run, below) => {
    const table = await below();
    const step = run.where.step;
    if (step === undefined) return table;
    const callable = callableOf({
      ctx: run.container,
      endsTurn: step.endsTurn,
      session: step.session,
      table,
    });
    const offeredTools = await offered(run, callable);
    const added = [
      ...catalogTools(callable, offeredTools, {
        catalog: catalogAnnouncements(callable),
        skills: {
          ...dynamicSkillAnnouncements(
            [...callable.skills.values()].filter(({ source }) => source !== undefined),
            { skillRoot: modelSkillRootOf(run.container) },
          ),
          ...(run.where.call?.skillCatalog === undefined
            ? {}
            : changedSkillAnnouncements(run.where.call.skillCatalog, run.where.call.record)),
        },
      }),
    ].filter(([name]) => !table.entries.has(name));
    const withCatalog = { ...table, entries: new Map([...table.entries, ...added]) };
    const built = buildStepCatalog({
      ctx: run.container,
      endsTurn: step.endsTurn,
      session: step.session,
      table: withCatalog,
    });
    return { ...withCatalog, catalog: built };
  },
};

async function offered(run: InternalLayerRun, callable: Callable): Promise<OfferedCatalogTools> {
  const reach = catalogReach(callable);
  const kept = await cachedSlot(run, SPEC, (_evaluation, previous) => {
    const combined = union(reach, previous as OfferedCatalogTools | null | undefined);
    return Object.values(combined).includes(true) ? { value: { ...combined } } : null;
  });
  return union(reach, kept?.value as OfferedCatalogTools | null | undefined);
}

function union(
  reach: OfferedCatalogTools,
  before: OfferedCatalogTools | null | undefined,
): OfferedCatalogTools {
  return {
    connections: reach.connections || before?.connections === true,
    searchableSkills: reach.searchableSkills || before?.searchableSkills === true,
    skills: reach.skills || before?.skills === true,
    subscriptions: reach.subscriptions || before?.subscriptions === true,
    tools: reach.tools || before?.tools === true,
  };
}
