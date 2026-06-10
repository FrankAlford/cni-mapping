import metrics from "@/data/processed/metrics.json";
import overview from "@/data/processed/overview.json";
import projects from "@/data/processed/projects.json";
import { HomeShell } from "@/components/home-shell";
import type { Metric, Overview, Project } from "@/lib/data-types";

const typedMetrics = metrics as Metric[];
const typedOverview = overview as Overview;
const typedProjects = projects as Project[];

export default function Home() {
  return (
    <HomeShell
      metrics={typedMetrics}
      overview={typedOverview}
      projects={typedProjects}
    />
  );
}
