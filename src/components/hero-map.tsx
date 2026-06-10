"use client";

import dynamic from "next/dynamic";

const HeroMapLeaflet = dynamic(
  () => import("./hero-map-leaflet").then((module) => module.HeroMapLeaflet),
  {
    ssr: false,
    loading: () => (
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-8 lg:col-span-5">
          <div className="space-y-4">
            <div className="h-3 w-44 bg-[var(--surface-strong)]" />
            <div className="h-40 bg-[var(--surface-alt)]" />
            <div className="h-28 bg-[var(--surface-alt)]" />
          </div>
          <div className="panel p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-28 bg-[var(--surface-alt)]" />
              <div className="h-28 bg-[var(--surface-alt)]" />
            </div>
          </div>
        </div>
        <div className="lg:col-span-7">
          <div className="overflow-hidden bg-[var(--hero-panel)] p-4">
            <div className="h-96 bg-[var(--hero-panel-soft)] sm:h-[32rem]" />
          </div>
        </div>
      </div>
    ),
  },
);

export { HeroMapLeaflet as HeroMap };
