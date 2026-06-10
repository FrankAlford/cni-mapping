import { mkdir, rename, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parse } from "csv-parse/sync";
import proj4 from "proj4";
import * as shapefile from "shapefile";
import xlsx from "xlsx";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..");
const RAW_ROOT = path.join(PROJECT_ROOT, "data", "raw");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "src", "data", "processed");
const PUBLIC_DATA_DIR = path.join(PROJECT_ROOT, "public", "data");

const CSV_PATH = path.join(RAW_ROOT, "cni_integrated.csv");
const CODEBOOK_PATH = path.join(RAW_ROOT, "cni_integrated_codebook.xlsx");
const CNI_SHP_PATH = path.join(RAW_ROOT, "cni_imp", "cni_imp.shp");
const METRO_SHP_PATH = path.join(RAW_ROOT, "metros_w_cni", "metros_w_cni.shp");
const CONUS_ALBERS =
  "+proj=aea +lat_1=29.5 +lat_2=45.5 +lat_0=23 +lon_0=-96 +x_0=0 +y_0=0 +datum=NAD83 +units=m +no_defs";
const WGS84 = "WGS84";

const PROJECT_FIELDS = [
  "GRANT_NUM",
  "E_PHA_DEV",
  "PROJ_CITY",
  "PROJ_STATE",
  "m_GEOID",
  "m_NAME",
  "GRANT_TYPE",
  "GRANT_YEAR",
  "GRANT_AMOU",
  "HOUSING_TY",
  "LEAD_APP",
  "CO_APP",
];

const CATEGORY_LABELS = {
  socioeconomic: "Socioeconomic",
  health: "Health",
  "climate change risk": "Climate",
  infrastructure: "Infrastructure",
};

const EXCLUDED_METRIC_KEYS = new Set(["prop_park", "open_parks"]);

function normalizeValue(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (trimmed === "") {
      return null;
    }

    const numeric = Number(trimmed);
    if (!Number.isNaN(numeric)) {
      return numeric;
    }

    return trimmed;
  }

  return value;
}

function metricFormatForKey(key) {
  if (key.startsWith("pct_") || key.startsWith("prop_")) {
    return "percent";
  }

  if (["medinc", "medren", "medval"].includes(key)) {
    return "currency";
  }

  if (key.startsWith("dist_")) {
    return "distance";
  }

  if (["pm25"].includes(key)) {
    return "decimal";
  }

  return "number";
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function buildMetrics(codebookRows, csvHeaders) {
  return codebookRows
    .filter((row) => row.variable && row.category && row.category !== "cni_project")
    .filter((row) => row.geography === "cni site")
    .filter((row) => !EXCLUDED_METRIC_KEYS.has(row.variable))
    .filter((row) => csvHeaders.includes(row.variable) && csvHeaders.includes(`${row.variable}_m`))
    .map((row) => ({
      key: row.variable,
      metroKey: `${row.variable}_m`,
      category: row.category,
      categoryLabel: CATEGORY_LABELS[row.category] ?? row.category,
      label: row.label ?? row.variable,
      source: row.source ?? null,
      format: metricFormatForKey(row.variable),
    }))
    .sort((a, b) => {
      if (a.categoryLabel === b.categoryLabel) {
        return a.label.localeCompare(b.label);
      }

      return a.categoryLabel.localeCompare(b.categoryLabel);
    });
}

function buildProjects(rows, metrics) {
  return rows.map((row) => {
    const project = {
      id: row.GRANT_NUM,
      slug: slugify(`${row.E_PHA_DEV}-${row.PROJ_CITY}-${row.PROJ_STATE}`),
      projectName: row.E_PHA_DEV,
      city: row.PROJ_CITY,
      state: row.PROJ_STATE,
      metroId: row.m_GEOID,
      metroName: row.m_NAME,
      grantType: row.GRANT_TYPE,
      grantYear: row.GRANT_YEAR,
      grantAmount: normalizeValue(row.GRANT_AMOU),
      housingType: row.HOUSING_TY,
      leadApplicant: row.LEAD_APP,
      coApplicant: row.CO_APP,
      metrics: {},
    };

    for (const metric of metrics) {
      const siteValue = normalizeValue(row[metric.key]);
      const metroValue = normalizeValue(row[metric.metroKey]);
      const difference =
        typeof siteValue === "number" && typeof metroValue === "number"
          ? siteValue - metroValue
          : null;

      project.metrics[metric.key] = {
        site: siteValue,
        metro: metroValue,
        difference,
      };
    }

    return project;
  });
}

function enrichFeatureCollection(collection, keyedRows, idKey) {
  return {
    ...collection,
    features: collection.features.map((feature) => {
      const match = keyedRows.get(feature.properties[idKey]);
      return {
        ...feature,
        properties: {
          ...feature.properties,
          ...(match ?? {}),
        },
      };
    }),
  };
}

function reprojectCoordinate(coordinate) {
  if (!Array.isArray(coordinate)) {
    return coordinate;
  }

  if (typeof coordinate[0] === "number" && typeof coordinate[1] === "number") {
    return proj4(CONUS_ALBERS, WGS84, coordinate);
  }

  return coordinate.map((entry) => reprojectCoordinate(entry));
}

function reprojectFeatureCollection(collection) {
  return {
    ...collection,
    features: collection.features.map((feature) => ({
      ...feature,
      geometry: {
        ...feature.geometry,
        coordinates: reprojectCoordinate(feature.geometry.coordinates),
      },
    })),
  };
}

async function main() {
  const [csvText, cniGeoJson, metroGeoJson] = await Promise.all([
    readFile(CSV_PATH, "utf-8"),
    shapefile.read(CNI_SHP_PATH),
    shapefile.read(METRO_SHP_PATH),
  ]);

  const workbook = xlsx.readFile(CODEBOOK_PATH);
  const codebookRows = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], {
    defval: null,
  });

  const rows = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  const csvHeaders = Object.keys(rows[0] ?? {});
  const metrics = buildMetrics(codebookRows, csvHeaders);
  const projects = buildProjects(rows, metrics);

  const projectSummaries = rows.map((row) =>
    PROJECT_FIELDS.reduce((acc, key) => {
      acc[key] = normalizeValue(row[key]);
      return acc;
    }, {}),
  );

  const projectsByGrant = new Map(projectSummaries.map((project) => [project.GRANT_NUM, project]));
  const metrosById = new Map(
    projectSummaries.map((project) => [
      project.m_GEOID,
      {
        m_GEOID: project.m_GEOID,
        m_NAME: project.m_NAME,
      },
    ]),
  );

  const enrichedCni = reprojectFeatureCollection(
    enrichFeatureCollection(cniGeoJson, projectsByGrant, "GRANT_NUM"),
  );
  const enrichedMetros = reprojectFeatureCollection(
    enrichFeatureCollection(metroGeoJson, metrosById, "m_GEOID"),
  );

  const overview = {
    projectCount: projects.length,
    metroCount: enrichedMetros.features.length,
    metricCount: metrics.length,
    categories: Array.from(
      metrics.reduce((map, metric) => {
        const current = map.get(metric.category) ?? {
          key: metric.category,
          label: metric.categoryLabel,
          count: 0,
        };
        current.count += 1;
        map.set(metric.category, current);
        return map;
      }, new Map()).values(),
    ),
    featuredMetrics: metrics
      .filter((metric) => ["pm25", "pct_asthm", "medinc"].includes(metric.key))
      .map((metric) => ({
        key: metric.key,
        label: metric.label,
        category: metric.categoryLabel,
      })),
  };

  await Promise.all([
    mkdir(OUTPUT_DIR, { recursive: true }),
    mkdir(PUBLIC_DATA_DIR, { recursive: true }),
  ]);
  await Promise.all([
    writeJsonAtomic(path.join(OUTPUT_DIR, "metrics.json"), metrics, true),
    writeJsonAtomic(path.join(OUTPUT_DIR, "projects.json"), projects, true),
    writeJsonAtomic(path.join(OUTPUT_DIR, "cni-sites.geojson"), enrichedCni),
    writeJsonAtomic(path.join(OUTPUT_DIR, "metros.geojson"), enrichedMetros),
    writeJsonAtomic(path.join(OUTPUT_DIR, "overview.json"), overview, true),
    writeJsonAtomic(path.join(PUBLIC_DATA_DIR, "cni-sites.geojson"), enrichedCni),
    writeJsonAtomic(path.join(PUBLIC_DATA_DIR, "metros.geojson"), enrichedMetros),
  ]);

  console.log(`Built ${projects.length} projects, ${metrics.length} metrics, and 2 map layers.`);
}

async function writeJsonAtomic(filePath, data, pretty = false) {
  const tempPath = `${filePath}.tmp`;
  const payload = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  await writeFile(tempPath, payload);
  await rename(tempPath, filePath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
