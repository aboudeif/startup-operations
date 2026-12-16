import { useState } from "react";
import { ArrowRight, Gauge, Package, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PRODUCT_KINDS, type ProductKind } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { uid } from "../helpers";
import type { AppState } from "../types";
import {
  activitiesForOutcome,
  activitiesForPillar,
  deleteCustomerOutcome,
  deleteCustomerSegment,
  deleteProduct,
  deleteProductPillar,
  outcomesForProduct,
  pillarsForOutcome,
  segmentsForProduct,
  valueModelCoverage,
} from "../value-model";
import { ConfirmDialog } from "./confirm-dialog";

const selectClassName =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

interface PendingDelete {
  title: string;
  description: string;
  run: () => void;
}

/**
 * Products & Value Model (M11): customer segments, products/services
 * with their value proposition, customer outcomes, product pillars,
 * the activities serving them, and KPIs. Edits commit on blur; deletes
 * confirm first and cascade per value-model.ts.
 */
export function ProductsTab({
  state,
  update,
  commitState,
}: {
  state: AppState;
  update: (patch: Partial<AppState>, successMessage?: string) => boolean;
  /** Commit a whole next planner state (cascade deletions). */
  commitState: (next: AppState, successMessage?: string) => boolean;
}) {
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [segmentName, setSegmentName] = useState("");
  const [segmentDescription, setSegmentDescription] = useState("");
  const [productName, setProductName] = useState("");
  const [productKind, setProductKind] = useState<ProductKind>("product");
  const [productDescription, setProductDescription] = useState("");
  const [productValueProposition, setProductValueProposition] = useState("");
  const [productSegmentIds, setProductSegmentIds] = useState<string[]>([]);
  const [outcomeDrafts, setOutcomeDrafts] = useState<Record<string, string>>({});
  const [pillarDrafts, setPillarDrafts] = useState<Record<string, string>>({});
  const [kpiName, setKpiName] = useState("");
  const [kpiDefinition, setKpiDefinition] = useState("");
  const [kpiTarget, setKpiTarget] = useState("");
  const [kpiUnit, setKpiUnit] = useState("");
  const [kpiProductId, setKpiProductId] = useState("");

  const coverage = valueModelCoverage(state);

  const requireName = (name: string): boolean => {
    if (name.trim()) return true;
    toast.error(STRINGS.products.nameRequired);
    return false;
  };

  const deleteButton = (label: string, pending: PendingDelete) => (
    <Button
      variant="ghost"
      size="icon"
      className="min-h-11 min-w-11 shrink-0 cursor-pointer text-destructive hover:text-destructive"
      aria-label={label}
      onClick={() => setPendingDelete(pending)}
    >
      <Trash2 aria-hidden="true" className="h-4 w-4" />
    </Button>
  );

  const activityNames = (activities: { id: string; name: string }[]) =>
    activities.length === 0 ? (
      <span className="text-xs text-muted-foreground">{STRINGS.products.noLinkedActivities}</span>
    ) : (
      <span className="flex flex-wrap gap-1.5">
        {activities.map((activity) => (
          <Badge key={activity.id} variant="secondary" className="rounded-full">
            {activity.name}
          </Badge>
        ))}
      </span>
    );

  return (
    <div className="space-y-4 sm:space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Package aria-hidden="true" className="h-4 w-4" /> {STRINGS.products.title}
          </CardTitle>
          <CardDescription>
            {STRINGS.products.description}{" "}
            {STRINGS.products.coverage(coverage.linkedActivities, coverage.totalActivities)}
            {coverage.outcomesWithoutActivities.length > 0 &&
              ` ${STRINGS.products.outcomesWithoutActivities(coverage.outcomesWithoutActivities.length)}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Add product / service */}
          <div className="grid gap-3 rounded-xl border border-border p-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="product-name">{STRINGS.products.productName}</Label>
              <Input
                id="product-name"
                value={productName}
                onChange={(event) => setProductName(event.target.value)}
                placeholder={STRINGS.products.productNamePlaceholder}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-kind">{STRINGS.products.productKind}</Label>
              <select
                id="product-kind"
                className={selectClassName}
                value={productKind}
                onChange={(event) => setProductKind(event.target.value as ProductKind)}
              >
                {PRODUCT_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {STRINGS.labels.productKinds[kind]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-description">{STRINGS.profile.descriptionLabel}</Label>
              <Textarea
                id="product-description"
                value={productDescription}
                onChange={(event) => setProductDescription(event.target.value)}
                placeholder={STRINGS.products.productDescriptionPlaceholder}
                rows={2}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-value-proposition">
                {STRINGS.products.productValueProposition}
              </Label>
              <Textarea
                id="product-value-proposition"
                value={productValueProposition}
                onChange={(event) => setProductValueProposition(event.target.value)}
                placeholder={STRINGS.products.productValuePropositionPlaceholder}
                rows={2}
              />
            </div>
            {state.customerSegments.length > 0 && (
              <fieldset className="space-y-2 md:col-span-2">
                <legend className="text-sm font-medium">{STRINGS.products.targetSegments}</legend>
                <div className="flex flex-wrap gap-3">
                  {state.customerSegments.map((segment) => (
                    <label
                      key={segment.id}
                      className="flex min-h-9 cursor-pointer items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={productSegmentIds.includes(segment.id)}
                        onChange={(event) =>
                          setProductSegmentIds((current) =>
                            event.target.checked
                              ? [...current, segment.id]
                              : current.filter((id) => id !== segment.id),
                          )
                        }
                      />
                      <span>{segment.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div>
              <Button
                className="min-h-11 cursor-pointer"
                onClick={() => {
                  if (!requireName(productName)) return;
                  update(
                    {
                      products: [
                        ...state.products,
                        {
                          id: uid(),
                          name: productName.trim(),
                          kind: productKind,
                          description: productDescription.trim(),
                          valueProposition: productValueProposition.trim(),
                          segmentIds: productSegmentIds,
                        },
                      ],
                    },
                    STRINGS.products.added,
                  );
                  setProductName("");
                  setProductDescription("");
                  setProductValueProposition("");
                  setProductSegmentIds([]);
                }}
              >
                <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                {STRINGS.products.addProduct}
              </Button>
            </div>
          </div>

          {state.products.length === 0 && (
            <p className="text-sm text-muted-foreground">{STRINGS.products.noProducts}</p>
          )}

          {state.products.map((product) => (
            <section
              key={product.id}
              aria-label={product.name}
              className="space-y-4 rounded-xl border border-border p-4"
            >
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                    {product.name}
                    <Badge variant="outline" className="rounded-full">
                      {STRINGS.labels.productKinds[product.kind]}
                    </Badge>
                    {segmentsForProduct(state, product).map((segment) => (
                      <Badge key={segment.id} variant="secondary" className="rounded-full">
                        {segment.name}
                      </Badge>
                    ))}
                  </h3>
                  {product.description && (
                    <p className="text-sm text-muted-foreground">{product.description}</p>
                  )}
                  {product.valueProposition && (
                    <p className="text-sm">
                      <span className="font-medium">
                        {STRINGS.products.chainValueProposition}:{" "}
                      </span>
                      {product.valueProposition}
                    </p>
                  )}
                </div>
                {deleteButton(`${STRINGS.products.deleteConfirm} ${product.name}`, {
                  title: STRINGS.products.deleteProductTitle,
                  description: STRINGS.products.deleteProductDescription(product.name),
                  run: () =>
                    commitState(deleteProduct(state, product.id), STRINGS.products.removed),
                })}
              </div>

              <div className="space-y-3 border-l-2 border-border pl-4">
                <h4 className="flex items-center gap-1.5 text-sm font-medium">
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  {STRINGS.products.outcomesTitle}
                </h4>
                {outcomesForProduct(state, product.id).length === 0 && (
                  <p className="text-sm text-muted-foreground">{STRINGS.products.noOutcomes}</p>
                )}
                {outcomesForProduct(state, product.id).map((outcome) => (
                  <div key={outcome.id} className="space-y-2 rounded-lg bg-muted/40 p-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                          <span className="text-muted-foreground">
                            {STRINGS.products.chainOutcome}:{" "}
                          </span>
                          {outcome.title}
                        </p>
                        {outcome.description && (
                          <p className="text-xs text-muted-foreground">{outcome.description}</p>
                        )}
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-medium">{STRINGS.products.chainActivities}:</span>
                          {activityNames(activitiesForOutcome(state, outcome.id))}
                        </p>
                      </div>
                      {deleteButton(`${STRINGS.products.deleteConfirm} ${outcome.title}`, {
                        title: STRINGS.products.deleteOutcomeTitle,
                        description: STRINGS.products.deleteOutcomeDescription(outcome.title),
                        run: () =>
                          commitState(
                            deleteCustomerOutcome(state, outcome.id),
                            STRINGS.products.removed,
                          ),
                      })}
                    </div>

                    <div className="space-y-2 border-l-2 border-border pl-3">
                      <p className="text-xs font-medium">{STRINGS.products.pillarsTitle}</p>
                      {pillarsForOutcome(state, outcome.id).length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          {STRINGS.products.noPillars}
                        </p>
                      )}
                      {pillarsForOutcome(state, outcome.id).map((pillar) => (
                        <div key={pillar.id} className="flex flex-wrap items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm">
                              <span className="text-muted-foreground">
                                {STRINGS.products.chainPillar}:{" "}
                              </span>
                              <span className="font-medium">{pillar.name}</span>
                              {pillar.description && (
                                <span className="text-muted-foreground">
                                  {" "}
                                  — {pillar.description}
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-medium">
                                {STRINGS.products.chainActivities}:
                              </span>
                              {activityNames(activitiesForPillar(state, pillar.id))}
                            </p>
                          </div>
                          {deleteButton(`${STRINGS.products.deleteConfirm} ${pillar.name}`, {
                            title: STRINGS.products.deletePillarTitle,
                            description: STRINGS.products.deletePillarDescription(pillar.name),
                            run: () =>
                              commitState(
                                deleteProductPillar(state, pillar.id),
                                STRINGS.products.removed,
                              ),
                          })}
                        </div>
                      ))}
                      <div className="flex flex-wrap gap-2">
                        <Input
                          aria-label={`${STRINGS.products.pillarName} — ${outcome.title}`}
                          className="min-w-48 flex-1"
                          value={pillarDrafts[outcome.id] ?? ""}
                          placeholder={STRINGS.products.pillarNamePlaceholder}
                          onChange={(event) =>
                            setPillarDrafts((current) => ({
                              ...current,
                              [outcome.id]: event.target.value,
                            }))
                          }
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-11 cursor-pointer"
                          onClick={() => {
                            const name = pillarDrafts[outcome.id] ?? "";
                            if (!requireName(name)) return;
                            update(
                              {
                                productPillars: [
                                  ...state.productPillars,
                                  {
                                    id: uid(),
                                    outcomeId: outcome.id,
                                    name: name.trim(),
                                    description: "",
                                  },
                                ],
                              },
                              STRINGS.products.added,
                            );
                            setPillarDrafts((current) => ({ ...current, [outcome.id]: "" }));
                          }}
                        >
                          <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                          {STRINGS.products.addPillar}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap gap-2">
                  <Input
                    aria-label={`${STRINGS.products.outcomeTitle} — ${product.name}`}
                    className="min-w-56 flex-1"
                    value={outcomeDrafts[product.id] ?? ""}
                    placeholder={STRINGS.products.outcomeTitlePlaceholder}
                    onChange={(event) =>
                      setOutcomeDrafts((current) => ({
                        ...current,
                        [product.id]: event.target.value,
                      }))
                    }
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 cursor-pointer"
                    onClick={() => {
                      const title = outcomeDrafts[product.id] ?? "";
                      if (!requireName(title)) return;
                      update(
                        {
                          customerOutcomes: [
                            ...state.customerOutcomes,
                            {
                              id: uid(),
                              productId: product.id,
                              title: title.trim(),
                              description: "",
                              segmentId: null,
                            },
                          ],
                        },
                        STRINGS.products.added,
                      );
                      setOutcomeDrafts((current) => ({ ...current, [product.id]: "" }));
                    }}
                  >
                    <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                    {STRINGS.products.addOutcome}
                  </Button>
                </div>
              </div>
            </section>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users aria-hidden="true" className="h-4 w-4" /> {STRINGS.products.segmentsTitle}
            </CardTitle>
            <CardDescription>{STRINGS.products.segmentsDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="segment-name">{STRINGS.products.segmentName}</Label>
              <Input
                id="segment-name"
                value={segmentName}
                onChange={(event) => setSegmentName(event.target.value)}
                placeholder={STRINGS.products.segmentNamePlaceholder}
              />
              <Input
                aria-label={STRINGS.products.segmentDescriptionPlaceholder}
                value={segmentDescription}
                onChange={(event) => setSegmentDescription(event.target.value)}
                placeholder={STRINGS.products.segmentDescriptionPlaceholder}
              />
              <Button
                size="sm"
                className="min-h-11 cursor-pointer"
                onClick={() => {
                  if (!requireName(segmentName)) return;
                  update(
                    {
                      customerSegments: [
                        ...state.customerSegments,
                        {
                          id: uid(),
                          name: segmentName.trim(),
                          description: segmentDescription.trim(),
                        },
                      ],
                    },
                    STRINGS.products.added,
                  );
                  setSegmentName("");
                  setSegmentDescription("");
                }}
              >
                <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                {STRINGS.products.addSegment}
              </Button>
            </div>
            {state.customerSegments.length === 0 && (
              <p className="text-sm text-muted-foreground">{STRINGS.products.noSegments}</p>
            )}
            {state.customerSegments.map((segment) => (
              <div
                key={segment.id}
                className="flex items-start gap-2 rounded-lg border border-border p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{segment.name}</p>
                  {segment.description && (
                    <p className="text-xs text-muted-foreground">{segment.description}</p>
                  )}
                </div>
                {deleteButton(`${STRINGS.products.deleteConfirm} ${segment.name}`, {
                  title: STRINGS.products.deleteSegmentTitle,
                  description: STRINGS.products.deleteSegmentDescription(segment.name),
                  run: () =>
                    commitState(deleteCustomerSegment(state, segment.id), STRINGS.products.removed),
                })}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge aria-hidden="true" className="h-4 w-4" /> {STRINGS.products.kpisTitle}
            </CardTitle>
            <CardDescription>{STRINGS.products.kpisDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="kpi-name">{STRINGS.products.kpiName}</Label>
                <Input
                  id="kpi-name"
                  value={kpiName}
                  onChange={(event) => setKpiName(event.target.value)}
                  placeholder={STRINGS.products.kpiNamePlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="kpi-product">{STRINGS.products.kpiProduct}</Label>
                <select
                  id="kpi-product"
                  className={selectClassName}
                  value={kpiProductId}
                  onChange={(event) => setKpiProductId(event.target.value)}
                >
                  <option value="">{STRINGS.products.startupWide}</option>
                  {state.products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                aria-label={STRINGS.products.kpiDefinition}
                value={kpiDefinition}
                onChange={(event) => setKpiDefinition(event.target.value)}
                placeholder={STRINGS.products.kpiDefinitionPlaceholder}
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  aria-label={STRINGS.products.kpiTarget}
                  value={kpiTarget}
                  onChange={(event) => setKpiTarget(event.target.value)}
                  placeholder={STRINGS.products.kpiTargetPlaceholder}
                />
                <Input
                  aria-label={STRINGS.products.kpiUnit}
                  value={kpiUnit}
                  onChange={(event) => setKpiUnit(event.target.value)}
                  placeholder={STRINGS.products.kpiUnitPlaceholder}
                />
              </div>
            </div>
            <Button
              size="sm"
              className="min-h-11 cursor-pointer"
              onClick={() => {
                if (!requireName(kpiName)) return;
                update(
                  {
                    kpis: [
                      ...state.kpis,
                      {
                        id: uid(),
                        name: kpiName.trim(),
                        definition: kpiDefinition.trim(),
                        target: kpiTarget.trim(),
                        unit: kpiUnit.trim(),
                        productId: kpiProductId || null,
                      },
                    ],
                  },
                  STRINGS.products.added,
                );
                setKpiName("");
                setKpiDefinition("");
                setKpiTarget("");
                setKpiUnit("");
                setKpiProductId("");
              }}
            >
              <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {STRINGS.products.addKpi}
            </Button>
            {state.kpis.length === 0 && (
              <p className="text-sm text-muted-foreground">{STRINGS.products.noKpis}</p>
            )}
            {state.kpis.map((kpi) => (
              <div
                key={kpi.id}
                className="flex items-start gap-2 rounded-lg border border-border p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {kpi.name}
                    {kpi.unit && <span className="text-muted-foreground"> ({kpi.unit})</span>}
                    {kpi.target && (
                      <span className="text-muted-foreground">
                        {" "}
                        · {STRINGS.products.kpiTarget}: {kpi.target}
                      </span>
                    )}
                  </p>
                  {kpi.definition && (
                    <p className="text-xs text-muted-foreground">{kpi.definition}</p>
                  )}
                </div>
                {deleteButton(`${STRINGS.products.deleteConfirm} ${kpi.name}`, {
                  title: STRINGS.products.deleteKpiTitle,
                  description: STRINGS.products.deleteKpiDescription(kpi.name),
                  run: () =>
                    update(
                      { kpis: state.kpis.filter((item) => item.id !== kpi.id) },
                      STRINGS.products.removed,
                    ),
                })}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={pendingDelete?.title ?? ""}
        description={pendingDelete?.description ?? ""}
        confirmLabel={STRINGS.products.deleteConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          pendingDelete?.run();
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
