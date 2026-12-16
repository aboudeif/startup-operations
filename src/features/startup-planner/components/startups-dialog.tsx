import { useState } from "react";
import { Building2, Check, Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { STRINGS } from "../../../config/i18n-en";
import type { StartupRecord, StartupRegistry } from "../startup-registry";
import { ConfirmDialog } from "./confirm-dialog";

/**
 * Multi-startup manager (M12): create, open/switch, rename, delete
 * (with explicit data-loss confirmation), and per-startup
 * backup/restore. The page owns registry + storage; this dialog only
 * collects intent.
 */
export function StartupsDialog({
  open,
  onOpenChange,
  registry,
  onSwitch,
  onCreate,
  onRename,
  onDelete,
  onBackup,
  onRestoreFile,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registry: StartupRegistry;
  onSwitch: (startupId: string) => void;
  onCreate: (name: string) => void;
  onRename: (startupId: string, name: string) => void;
  onDelete: (record: StartupRecord) => void;
  onBackup: (record: StartupRecord) => void;
  onRestoreFile: (record: StartupRecord, file: File) => void;
}) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<StartupRecord | null>(null);

  const create = () => {
    if (!newName.trim()) {
      toast.error(STRINGS.startups.nameRequired);
      return;
    }
    onCreate(newName.trim());
    setNewName("");
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 aria-hidden="true" className="h-4 w-4" /> {STRINGS.startups.title}
            </DialogTitle>
            <DialogDescription>{STRINGS.startups.description}</DialogDescription>
          </DialogHeader>

          <ul className="space-y-2">
            {registry.startups.map((record) => {
              const isCurrent = record.id === registry.activeStartupId;
              return (
                <li
                  key={record.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3"
                >
                  {editingId === record.id ? (
                    <>
                      <Input
                        aria-label={STRINGS.startups.editName(record.name)}
                        className="min-w-40 flex-1"
                        value={editingName}
                        onChange={(event) => setEditingName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && editingName.trim()) {
                            onRename(record.id, editingName.trim());
                            setEditingId(null);
                          }
                        }}
                      />
                      <Button
                        size="sm"
                        className="min-h-11 cursor-pointer"
                        disabled={!editingName.trim()}
                        onClick={() => {
                          onRename(record.id, editingName.trim());
                          setEditingId(null);
                        }}
                      >
                        <Check aria-hidden="true" className="mr-1.5 h-4 w-4" />
                        {STRINGS.startups.saveName}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {record.name}
                      </span>
                      {isCurrent && (
                        <Badge variant="secondary" className="rounded-full">
                          {STRINGS.startups.current}
                        </Badge>
                      )}
                      {!isCurrent && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-11 cursor-pointer"
                          onClick={() => {
                            onSwitch(record.id);
                            onOpenChange(false);
                          }}
                        >
                          {STRINGS.startups.open}
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="min-h-11 min-w-11 cursor-pointer"
                        aria-label={STRINGS.startups.editName(record.name)}
                        onClick={() => {
                          setEditingId(record.id);
                          setEditingName(record.name);
                        }}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="min-h-11 min-w-11 cursor-pointer"
                        aria-label={STRINGS.startups.backup(record.name)}
                        onClick={() => onBackup(record)}
                      >
                        <Download aria-hidden="true" className="h-4 w-4" />
                      </Button>
                      <label>
                        <input
                          type="file"
                          accept="application/json"
                          className="hidden"
                          aria-label={STRINGS.startups.restore(record.name)}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) onRestoreFile(record, file);
                            event.target.value = "";
                          }}
                        />
                        <Button size="icon" variant="ghost" asChild className="min-h-11 min-w-11">
                          <span className="cursor-pointer">
                            <Upload aria-hidden="true" className="h-4 w-4" />
                          </span>
                        </Button>
                      </label>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="min-h-11 min-w-11 cursor-pointer text-destructive hover:text-destructive"
                        aria-label={STRINGS.startups.delete(record.name)}
                        onClick={() => setPendingDelete(record)}
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="space-y-2 border-t border-border pt-4">
            <Label htmlFor="new-startup-name">{STRINGS.startups.createTitle}</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="new-startup-name"
                className="min-w-48 flex-1"
                value={newName}
                placeholder={STRINGS.startups.namePlaceholder}
                aria-label={STRINGS.startups.name}
                onChange={(event) => setNewName(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && create()}
              />
              <Button className="min-h-11 cursor-pointer" onClick={create}>
                <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                {STRINGS.startups.create}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={STRINGS.startups.deleteTitle}
        description={pendingDelete ? STRINGS.startups.deleteDescription(pendingDelete.name) : ""}
        confirmLabel={STRINGS.startups.deleteConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingDelete) onDelete(pendingDelete);
          setPendingDelete(null);
          onOpenChange(false);
        }}
      />
    </>
  );
}
