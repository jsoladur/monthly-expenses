"use client";

import { useState, type ReactNode } from "react";
import { SegmentedTrack, segmentClass } from "@/components/ui/segmented";

interface MonthWorkspaceTabsProps {
  actualsTab: ReactNode;
  incomesTab: ReactNode;
  reservedTab: ReactNode;
  /** UC-38: possible duplicates, first sub-tab of Review. */
  checkDuplicatesTab: ReactNode;
  /** UC-25: estimate check, second sub-tab of Review. */
  checkEstimatesTab: ReactNode;
  statsTab: ReactNode;
  helpTab: ReactNode;
  labels: {
    data: string;
    check: string;
    checkFlagged: string;
    checkDuplicates: string;
    checkEstimates: string;
    stats: string;
    actuals: string;
    incomes: string;
    reserved: string;
    help: string;
  };
  counts: {
    actuals: number;
    incomes: number;
    reserved: number;
    /** Duplicate groups (UC-38) plus flagged estimate categories (UC-25); badge hidden at 0. */
    flagged: number;
    /** Duplicate groups shown in the Review tab (UC-38). */
    duplicates: number;
    /** Categories flagged by the estimate check (UC-25). */
    estimates: number;
  };
}

type ParentTab = "data" | "check" | "stats" | "help";
type DataTab = "actuals" | "incomes" | "reserved";
type CheckTab = "duplicates" | "estimates";

export function MonthWorkspaceTabs({
  actualsTab,
  incomesTab,
  reservedTab,
  checkDuplicatesTab,
  checkEstimatesTab,
  statsTab,
  helpTab,
  labels,
  counts,
}: MonthWorkspaceTabsProps) {
  const [activeParentTab, setActiveParentTab] = useState<ParentTab>("data");

  const [activeDataTab, setActiveDataTab] = useState<DataTab>("actuals");

  // Open the Review sub-tab that has something to look at; duplicates first.
  const [activeCheckTab, setActiveCheckTab] = useState<CheckTab>(
    counts.duplicates === 0 && counts.estimates > 0 ? "estimates" : "duplicates",
  );

  const checkTabs = [
    { id: "duplicates" as const, label: labels.checkDuplicates, count: counts.duplicates },
    { id: "estimates" as const, label: labels.checkEstimates, count: counts.estimates },
  ];

  const dataTabs = [
    { id: "actuals" as const, label: labels.actuals, count: counts.actuals },
    { id: "reserved" as const, label: labels.reserved, count: counts.reserved },
    { id: "incomes" as const, label: labels.incomes, count: counts.incomes },
  ];

  const parentTabs: Array<{ id: ParentTab; label: string }> = [
    { id: "data", label: labels.data },
    { id: "check", label: labels.check },
    { id: "stats", label: labels.stats },
    { id: "help", label: labels.help },
  ];

  return (
    <div className="flex flex-col gap-4">
      <SegmentedTrack
        label="Main sections"
        count={parentTabs.length}
        index={parentTabs.findIndex((tab) => tab.id === activeParentTab)}
      >
        {parentTabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeParentTab === tab.id}
            aria-controls={`tabpanel-${tab.id}`}
            onClick={() => setActiveParentTab(tab.id)}
            data-testid={`month-tab-${tab.id}`}
            className={segmentClass(activeParentTab === tab.id)}
          >
            <span className="truncate">{tab.label}</span>
            {tab.id === "check" && counts.flagged > 0 && (
              <span
                className="bg-destructive min-w-[1.125rem] shrink-0 rounded-full px-1 text-center text-[11px] leading-[1.125rem] font-bold text-white tabular-nums"
                aria-label={labels.checkFlagged}
                data-testid="estimate-check-badge"
              >
                {counts.flagged}
              </span>
            )}
          </button>
        ))}
      </SegmentedTrack>

      {activeParentTab === "data" && (
        <>
          <SegmentedTrack
            label="Data sections"
            count={dataTabs.length}
            index={dataTabs.findIndex((tab) => tab.id === activeDataTab)}
          >
            {dataTabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeDataTab === tab.id}
                aria-controls={`tabpanel-${tab.id}`}
                onClick={() => setActiveDataTab(tab.id)}
                className={segmentClass(activeDataTab === tab.id)}
              >
                <span className="truncate">{tab.label}</span>
                <span className="text-muted-foreground">{tab.count}</span>
              </button>
            ))}
          </SegmentedTrack>

          <div role="tabpanel" id="tabpanel-actuals" hidden={activeDataTab !== "actuals"}>
            {activeDataTab === "actuals" && actualsTab}
          </div>

          <div role="tabpanel" id="tabpanel-incomes" hidden={activeDataTab !== "incomes"}>
            {activeDataTab === "incomes" && incomesTab}
          </div>

          <div role="tabpanel" id="tabpanel-reserved" hidden={activeDataTab !== "reserved"}>
            {activeDataTab === "reserved" && reservedTab}
          </div>
        </>
      )}

      {activeParentTab === "check" && (
        <div role="tabpanel" id="tabpanel-check" className="flex flex-col gap-4">
          <SegmentedTrack
            label="Review sections"
            count={checkTabs.length}
            index={checkTabs.findIndex((tab) => tab.id === activeCheckTab)}
          >
            {checkTabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeCheckTab === tab.id}
                aria-controls={`tabpanel-check-${tab.id}`}
                onClick={() => setActiveCheckTab(tab.id)}
                data-testid={`review-tab-${tab.id}`}
                className={segmentClass(activeCheckTab === tab.id)}
              >
                <span className="truncate">{tab.label}</span>
                {tab.count > 0 ? (
                  <span className="bg-destructive min-w-[1.125rem] shrink-0 rounded-full px-1 text-center text-[11px] leading-[1.125rem] font-bold text-white tabular-nums">
                    {tab.count}
                  </span>
                ) : (
                  <span className="text-muted-foreground">0</span>
                )}
              </button>
            ))}
          </SegmentedTrack>

          <div
            role="tabpanel"
            id="tabpanel-check-duplicates"
            hidden={activeCheckTab !== "duplicates"}
          >
            {activeCheckTab === "duplicates" && checkDuplicatesTab}
          </div>

          <div
            role="tabpanel"
            id="tabpanel-check-estimates"
            hidden={activeCheckTab !== "estimates"}
          >
            {activeCheckTab === "estimates" && checkEstimatesTab}
          </div>
        </div>
      )}

      {activeParentTab === "stats" && (
        <div role="tabpanel" id="tabpanel-stats">
          {statsTab}
        </div>
      )}

      {activeParentTab === "help" && (
        <div role="tabpanel" id="tabpanel-help">
          {helpTab}
        </div>
      )}
    </div>
  );
}
