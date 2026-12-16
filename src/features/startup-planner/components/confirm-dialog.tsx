import { useEffect, useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * In-app confirmation dialog. Replaces native `confirm()`, which some
 * browsers/webviews suppress silently (the reset action appeared to do
 * nothing there).
 *
 * Focus management (M6): these dialogs are opened from state, not a
 * Radix trigger, so the opener is remembered when the dialog opens and
 * focus returns to it on close. If the opener was removed by the
 * confirmed action (e.g. the deleted row), focus falls back to the
 * main content landmark instead of being lost to <body>. Cancel is
 * focused first so an accidental Enter never confirms a deletion.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
}) {
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    if (!open && wasOpenRef.current) {
      const opener = openerRef.current;
      openerRef.current = null;
      // Wait for Radix to unmount the dialog before moving focus.
      requestAnimationFrame(() => {
        if (opener && opener.isConnected) opener.focus();
        else document.getElementById("main-content")?.focus();
      });
    }
    wasOpenRef.current = open;
  }, [open]);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="whitespace-pre-line">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus className="min-h-11 w-full cursor-pointer sm:w-auto">
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            className="min-h-11 w-full cursor-pointer bg-destructive text-destructive-foreground hover:bg-destructive/90 sm:w-auto"
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
