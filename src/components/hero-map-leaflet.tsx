"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CircleMarker, GeoJSON, MapContainer, Pane, useMapEvents } from "react-leaflet";
import type { LatLngBoundsExpression, StyleFunction } from "leaflet";
import { feature } from "topojson-client";
import usAtlas from "us-atlas/states-10m.json";

import { withBasePath } from "@/lib/base-path";
import type { Project } from "@/lib/data-types";

type Feature = {
  type: string;
  properties: Record<string, unknown>;
  geometry: {
    type: string;
    coordinates: unknown;
  };
};

type FeatureCollection = {
  type: string;
  features: Feature[];
};

type MarkerPoint = {
  id: string;
  city: string;
  coordinates: [number, number];
  name: string;
  state: string;
};

type Props = {
  projects: Project[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
};

type MapSelectionOverlayProps = {
  onClose: () => void;
  onViewDetails: () => void;
  position: [number, number];
  project: Project;
};

// [lat, long], [lat, long] for bounds of where you can scroll around on the map
const MAP_BOUNDS: LatLngBoundsExpression = [
  [25.2, -124.4],
  [49.4, -66.7],
];

const MAP_CENTER: [number, number] = [38.4, -95.6];
const EXCLUDED_STATE_IDS = new Set(["02", "15", "60", "66", "69", "72", "78"]);

function polygonCenter(coordinates: unknown): [number, number] | null {
  const points: [number, number][] = [];

  function walk(value: unknown) {
    if (!Array.isArray(value)) {
      return;
    }

    if (
      value.length >= 2 &&
      typeof value[0] === "number" &&
      typeof value[1] === "number"
    ) {
      points.push([value[1], value[0]]);
      return;
    }

    value.forEach((entry) => walk(entry));
  }

  walk(coordinates);

  if (!points.length) {
    return null;
  }

  const [latTotal, lngTotal] = points.reduce(
    (acc, point) => [acc[0] + point[0], acc[1] + point[1]],
    [0, 0],
  );

  return [latTotal / points.length, lngTotal / points.length];
}

function MapSelectionOverlay({
  onClose,
  onViewDetails,
  position,
  project,
}: MapSelectionOverlayProps) {
  const [overlayStyle, setOverlayStyle] = useState<{
    left: number;
    top: number;
    visibility: "hidden" | "visible";
  }>({
    left: 0,
    top: 0,
    visibility: "hidden",
  });

  const map = useMapEvents({});

  // For the popup
  useEffect(() => {
    function updatePosition() {
      const point = map.latLngToContainerPoint(position);
      const container = map.getContainer();
      const width = container.clientWidth;
      const height = container.clientHeight;
      const boxWidth = 208;
      const boxHeight = 112;
      const offsetX = -(boxWidth / 2) -95;
      const gap = 20;
      const shouldPlaceBelow = point.y - boxHeight - gap < 16;
      const offsetY = shouldPlaceBelow ? gap : -(boxHeight + gap);
      const left = Math.min(
        Math.max(point.x + offsetX, 16),
        Math.max(width - boxWidth - 16, 16),
      );
      const top = Math.min(
        Math.max(point.y + offsetY, 16),
        Math.max(height - boxHeight - 16, 16),
      );

      setOverlayStyle({
        left,
        top,
        visibility: "visible",
      });
    }

    map.on("move zoom resize", updatePosition);
    updatePosition();

    return () => {
      map.off("move zoom resize", updatePosition);
    };
  }, [map, position]);

  return createPortal(
    <div
      className="hero-map-selection"
      style={{
        left: `${overlayStyle.left}px`,
        top: `${overlayStyle.top}px`,
        visibility: overlayStyle.visibility,
      }}
    >
      <button
        type="button"
        className="hero-map-selection__close"
        aria-label="Close project preview"
        onClick={onClose}
      >
        ×
      </button>
      <h3 className="mt-1.5 text-[1.02rem] font-bold leading-tight text-[var(--foreground)]">
        {project.projectName}
      </h3>
      <p className="mt-1.5 text-[0.82rem] leading-5 text-[var(--text-muted)]">
        {project.city}, {project.state}
      </p>
      <button
        type="button"
        className="button-primary mt-3 min-h-[2.4rem] px-3 py-2 text-[0.8rem]"
        onClick={onViewDetails}
      >
        View project details
      </button>
    </div>,
    map.getContainer(),
  );
}

export function HeroMapLeaflet({
  projects,
  selectedProjectId,
  onSelectProject,
}: Props) {
  const [isReadyToMountMap, setIsReadyToMountMap] = useState(false);
  const [cniSites, setCniSites] = useState<FeatureCollection | null>(null);
  const [metros, setMetros] = useState<FeatureCollection | null>(null);
  const [hasMapSelection, setHasMapSelection] = useState(false);
  const [selectedPopupPosition, setSelectedPopupPosition] = useState<[number, number] | null>(null);

  useEffect(() => {
    setIsReadyToMountMap(true);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadMapData() {
      const [cniResponse, metroResponse] = await Promise.all([
        fetch(withBasePath("/data/cni-sites.geojson")),
        fetch(withBasePath("/data/metros.geojson")),
      ]);

      const [cniJson, metroJson] = await Promise.all([
        cniResponse.json(),
        metroResponse.json(),
      ]);

      if (!cancelled) {
        setCniSites(cniJson);
        setMetros(metroJson);
      }
    }

    loadMapData().catch((error) => {
      console.error("Failed to load map data", error);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeProject =
    projects.find((project) => project.id === selectedProjectId) ?? projects[0];
  const activeMetroId = activeProject?.metroId;
  const stateBoundaries = useMemo(() => {
    const atlas = usAtlas as {
      objects: {
        states: unknown;
      };
    };
    const geo = feature(
      atlas as never,
      atlas.objects.states as never,
    ) as unknown as FeatureCollection;

    return {
      ...geo,
      features: geo.features.filter((state) => {
        const id = String(state.properties?.id ?? state.properties?.STATEFP ?? "");
        return !EXCLUDED_STATE_IDS.has(id.padStart(2, "0"));
      }),
    } satisfies FeatureCollection;
  }, []);

  const siteMarkers = useMemo(() => {
    if (!cniSites) {
      return [];
    }

    return cniSites.features
      .map((mapFeature) => {
        const projectId = mapFeature.properties?.GRANT_NUM;
        const project = projects.find((entry) => entry.id === projectId);
        const center = polygonCenter(mapFeature.geometry.coordinates);

        if (!project || !center) {
          return null;
        }

        return {
          id: project.id,
          city: project.city,
          coordinates: center,
          name: project.projectName,
          state: project.state,
        } satisfies MarkerPoint;
      })
      .filter(Boolean) as MarkerPoint[];
  }, [cniSites, projects]);

  const stateStyle: StyleFunction = () => ({
    color: "rgba(255,255,255,0.68)",
    fillOpacity: 0,
    opacity: 0.75,
    weight: 1,
  });

  const metroStyle: StyleFunction = (featureData) => {
    const isActive = featureData?.properties?.m_GEOID === activeMetroId;

    return {
      color: isActive ? "#dcb566" : "rgba(255,255,255,0.36)",
      fillColor: isActive ? "#1d8a74" : "#0b5e4f",
      fillOpacity: isActive ? 0.44 : 0.2,
      weight: isActive ? 1.6 : 0.9,
    };
  };

  const cniStyle: StyleFunction = (featureData) => {
    const isActive = featureData?.properties?.GRANT_NUM === selectedProjectId;

    return {
      color: isActive ? "#dcb566" : "#0a3b32",
      fillColor: isActive ? "#17836d" : "#0e5043",
      fillOpacity: isActive ? 0.94 : 0.82,
      weight: isActive ? 1.8 : 1,
    };
  };

  function handleMapSelection(projectId: string, position: [number, number]) {
    setHasMapSelection(true);
    setSelectedPopupPosition(position);
    onSelectProject(projectId);
  }

  function handleViewProjectDetails() {
    const detailsSection = document.getElementById("by-project");
    detailsSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="space-y-6 py-10 text-white lg:py-12">
      <div className="space-y-4">
        <h1 className="max-w-[56rem] text-[1.6rem] font-bold leading-[1] md:text-[2.2rem] lg:text-[3rem]">
          Explore Conditions Across CNI Sites
        </h1>
        <p className="max-w-[60rem] font-sans text-[1.2rem] leading-7 text-[rgba(255,255,255,0.82)] md:text-[1.28rem]">
          This website presents detailed information on the socio-economic, health, infrastructure, and climate
          indicators across the Choice Neighborhoods Initiative (CNI) sites. By integrating data from multiple sources,
          we offer comprehensive statistics at the CNI project level and compare them with metropolitan averages. This
          information aims to inform policy interventions designed to enhance climate resilience and reduce health disparities
          among affordable housing residents in comparison to their counterparts.
        </p>
        <p className="font-sans max-w-none text-[0.96rem] leading-7 text-[rgba(255,255,255,0.76)] lg:max-w-[72rem]">
          Click a location or scroll down for detailed information.
        </p>
      </div>

      <div className="relative overflow-hidden bg-[var(--hero-panel)]">
        <div className="h-[28rem] sm:h-[34rem] lg:h-[40rem]">
          {isReadyToMountMap ? (
            <MapContainer
              key="cni-hero-map"
              center={MAP_CENTER}
              zoom={4.7}
              maxBounds={MAP_BOUNDS}
              maxBoundsViscosity={1}
              minZoom={3}
              zoomSnap={0.1}
              scrollWheelZoom={false}
              zoomControl={false}
              attributionControl={false}
              className="h-full w-full"
            >
              <Pane name="states" style={{ zIndex: 200 }}>
                <GeoJSON data={stateBoundaries as never} style={stateStyle} />
              </Pane>
              <Pane name="metros" style={{ zIndex: 300 }}>
                {metros ? <GeoJSON data={metros as never} style={metroStyle} /> : null}
              </Pane>
              <Pane name="sites" style={{ zIndex: 450 }}>
                {cniSites ? (
                  <GeoJSON
                    data={cniSites as never}
                    style={cniStyle}
                    onEachFeature={(featureData, layer) => {
                      const projectId = featureData.properties?.GRANT_NUM as
                        | string
                        | undefined;
                      const project = projects.find((entry) => entry.id === projectId);

                      if (project) {
                        layer.bindTooltip(
                          `<strong>${project.projectName}</strong><br/>${project.city}, ${project.state}`,
                          { sticky: true, direction: "top", offset: [0, -8] },
                        );
                      }

                      layer.on({
                        click: (event) => {
                          if (projectId) {
                            handleMapSelection(projectId, [
                              event.latlng.lat,
                              event.latlng.lng,
                            ]);
                          }
                        },
                      });
                    }}
                  />
                ) : null}
              </Pane>
              <Pane name="markers" style={{ zIndex: 550 }}>
                {siteMarkers.map((marker) => {
                  const isActive = marker.id === selectedProjectId;

                  return (
                    <CircleMarker
                      key={marker.id}
                      center={marker.coordinates}
                      radius={isActive ? 6 : 4.5}
                      pathOptions={{
                        color: "#0a3b32",
                        fillColor: "#dcb566",
                        fillOpacity: 1,
                        weight: isActive ? 2 : 1.25,
                      }}
                      eventHandlers={{
                        click: () =>
                          handleMapSelection(marker.id, marker.coordinates),
                      }}
                    />
                  );
                })}
              </Pane>
              {hasMapSelection && activeProject && selectedPopupPosition ? (
                <MapSelectionOverlay
                  position={selectedPopupPosition}
                  project={activeProject}
                  onClose={() => {
                    setHasMapSelection(false);
                    setSelectedPopupPosition(null);
                  }}
                  onViewDetails={handleViewProjectDetails}
                />
              ) : null}
            </MapContainer>
          ) : null}

          {!isReadyToMountMap || !cniSites || !metros ? (
            <div className="absolute inset-0 grid place-items-center bg-[rgba(0,77,64,0.86)] text-sm font-semibold text-white">
              Loading map layers...
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-5 text-[0.78rem] font-semibold uppercase tracking-[0.12em] text-[rgba(255,255,255,0.78)]">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-3.5 w-3.5 border border-[rgba(255,255,255,0.5)] bg-[rgba(255,255,255,0.14)]" />
          Metro areas
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex h-3 w-3 rounded-full border border-[#0a3b32] bg-[#dcb566]" />
          Site markers
        </div>
      </div>
    </section>
  );
}
