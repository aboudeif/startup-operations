import { useState } from "react";
import { AlertTriangle, Download, History, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { STRINGS } from "../../../config/i18n-en";
import { ConfirmDialog } from "./confirm-dialog";

/**
 * Recovery flow shown when stored data is corrupt or from a newer
 * schema version. The original payload is preserved (backup slot) and
 * autosave is disabled by the caller until the user chooses: restore
 * the backup, export the damaged payload, or explicitly start fresh.
 */
export function RecoveryPanel({
  title,
  status,
  schemaVersion,
  canRestoreBackup,
  startFreshDescription,
  onRestoreBackup,
  onExportCorrupt,
  onStartFresh,
}: {
  title: string;
  status: "corrupt" | "unsupported";
  schemaVersion?: number;
  canRestoreBackup: boolean;
  startFreshDescription: string;
  onRestoreBackup: () => void;
  onExportCorrupt: () => void;
  onStartFresh: () => void;
}) {
  const [confirmingFresh, setConfirmingFresh] = useState(false);
  const description =
    status === "unsupported" && schemaVersion !== undefined
      ? STRINGS.recovery.unsupportedDescription(schemaVersion)
      : STRINGS.recovery.corruptDescription;

  return (
    <Card className="mx-auto max-w-2xl border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="h-5 w-5 text-destructive" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button onClick={onRestoreBackup} disabled={!canRestoreBackup} className="cursor-pointer">
            <History className="mr-1.5 h-4 w-4" />
            {STRINGS.recovery.restoreBackup}
          </Button>
          <Button variant="outline" onClick={onExportCorrupt} className="cursor-pointer">
            <Download className="mr-1.5 h-4 w-4" />
            {STRINGS.recovery.exportCorrupt}
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirmingFresh(true)}
            className="cursor-pointer text-destructive hover:text-destructive"
          >
            <RotateCcw className="mr-1.5 h-4 w-4" />
            {STRINGS.recovery.startFresh}
          </Button>
        </div>
        {!canRestoreBackup && (
          <p className="text-xs text-muted-foreground">{STRINGS.recovery.noBackup}</p>
        )}
      </CardContent>
      <ConfirmDialog
        open={confirmingFresh}
        onOpenChange={setConfirmingFresh}
        title={STRINGS.recovery.startFreshTitle}
        description={startFreshDescription}
        confirmLabel={STRINGS.recovery.startFreshConfirm}
        cancelLabel={STRINGS.recovery.cancel}
        onConfirm={() => {
          setConfirmingFresh(false);
          onStartFresh();
        }}
      />
    </Card>
  );
}
