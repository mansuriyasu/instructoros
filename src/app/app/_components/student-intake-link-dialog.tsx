'use client';

import { useState } from 'react';
import { ClipboardCopy, Link2, Loader2, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useSession } from '@/firebase';
import { getAuthenticatedHeaders } from '@/lib/authenticated-fetch';
import { useToast } from '@/hooks/use-toast';

interface StudentIntakeLinkDialogProps {
  triggerLabel?: string;
  /** Controlled mode: open from another control and hide the built-in trigger. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function canCreateIntakeLink(role: string | null | undefined) {
  return role === 'schoolAdmin' || role === 'soloInstructor' || role === 'mainAdmin';
}

export function StudentIntakeLinkDialog({ triggerLabel = 'Share Link', open: controlledOpen, onOpenChange }: StudentIntakeLinkDialogProps) {
  const { activeTenantId, role } = useSession();
  const { toast } = useToast();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled ? (next: boolean) => onOpenChange?.(next) : setUncontrolledOpen;
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState('');
  const canCreate = canCreateIntakeLink(role);

  if (!canCreate) return null;

  const getLink = async () => {
    if (!activeTenantId) return;
    setLoading(true);
    try {
      const response = await fetch('/api/student-intake', {
        method: 'POST',
        headers: {
          ...(await getAuthenticatedHeaders()),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tenantId: activeTenantId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setLink(`${window.location.origin}${data.path || `/register/${data.slug}`}`);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could not get form link',
        description:
          error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    toast({
      title: 'Link copied',
      description: 'Send it to students by WhatsApp, email, QR code, or website.',
    });
  };

  const share = async () => {
    if (typeof navigator.share !== 'function') {
      await copy();
      return;
    }
    await navigator.share({
      title: 'Student registration',
      text: 'Please complete your student registration using this secure InstructorOS link.',
      url: link,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button variant="outline" className="h-11 w-11 gap-2 rounded-2xl px-0 font-semibold sm:w-auto sm:px-4" aria-label={triggerLabel}>
            <Link2 className="h-4 w-4" />
            <span className="hidden sm:inline">{triggerLabel}</span>
          </Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Student self-registration</DialogTitle>
          <DialogDescription>
            Use one permanent, friendly registration link for this workspace.
            Every submission is added to your Students list for review.
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold">Permanent registration link</p>
            <div className="break-all rounded-lg border bg-muted p-3 text-sm">
              {link}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button onClick={share} className="gap-2">
                <Share2 className="h-4 w-4" />
                Share
              </Button>
              <Button onClick={copy} variant="outline" className="gap-2">
                <ClipboardCopy className="h-4 w-4" />
                Copy
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              This link stays active for the workspace until you replace or
              disable it later.
            </p>
          </div>
        ) : (
          <Button
            onClick={getLink}
            disabled={loading || !activeTenantId}
            className="h-12 gap-2"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Link2 className="h-4 w-4" />
            )}
            {loading ? 'Getting link...' : 'Show registration link'}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
