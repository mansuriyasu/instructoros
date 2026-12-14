'use client';

import { useEffect, useState } from 'react';
import { Building2, Pencil, Plus, Search, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AddressAutocompleteInput } from '@/components/address-autocomplete-input';
import { AddressActions, NavigateMenu } from '@/components/navigation/address-navigation';
import { examCentreSearchQuery } from '@/lib/exam-centre';
import { useToast } from '@/hooks/use-toast';

interface ExamNavigationProps {
  pickupAddress?: string | null;
  isCustomPickup?: boolean;
  centreName?: string | null;
  centreAddress?: string | null;
  onSaveCentreAddress?: (address: string) => Promise<void>;
}

/** Road test day: one row to drive to the student's pickup, one to drive to the test centre. */
export function ExamNavigation({ pickupAddress, isCustomPickup, centreName, centreAddress, onSaveCentreAddress }: ExamNavigationProps) {
  const { toast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const searchQuery = examCentreSearchQuery(centreName);

  // A different booking opened in the same popup starts fresh.
  useEffect(() => {
    setIsEditing(false);
    setDraft('');
  }, [centreName, centreAddress]);

  const startEditing = () => {
    setDraft(centreAddress || '');
    setIsEditing(true);
  };

  const save = async (value = draft) => {
    const address = value.trim();
    if (!address || !onSaveCentreAddress) return;
    setIsSaving(true);
    try {
      await onSaveCentreAddress(address);
      setIsEditing(false);
    } catch (error) {
      console.error('Failed to save exam centre address', error);
      toast({ variant: 'destructive', title: 'Could not save the address' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border bg-[#f7fbff] p-4">
      <div>
        <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <UserRound className="h-4 w-4 text-sky-600" /> Pickup
          {isCustomPickup && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Not home</span>}
        </div>
        {pickupAddress ? (
          <>
            <NavigateMenu address={pickupAddress}>
              <button type="button" className="block w-full text-left text-sm text-muted-foreground">{pickupAddress}</button>
            </NavigateMenu>
            <AddressActions address={pickupAddress} className="mt-2" />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">No pickup address added</p>
        )}
      </div>

      <div className="border-t pt-4">
        <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Building2 className="h-4 w-4 text-indigo-600" />
          <span className="min-w-0 flex-1 truncate">Test centre{centreName ? ` · ${centreName}` : ''}</span>
          {centreAddress && !isEditing && onSaveCentreAddress && (
            <Button type="button" variant="ghost" size="sm" onClick={startEditing} className="h-7 shrink-0 px-2 text-xs" aria-label="Change test centre address">
              <Pencil className="mr-1 h-3 w-3" /> Change
            </Button>
          )}
        </div>

        {isEditing ? (
          <div className="space-y-2">
            <AddressAutocompleteInput
              aria-label="Test centre address"
              value={draft}
              onChange={event => setDraft(event.target.value)}
              onAddressSelect={address => setDraft(address)}
              placeholder="Test centre street address"
              className="h-10 rounded-xl bg-white"
              autoFocus
            />
            <div className="flex gap-2">
              <Button type="button" size="sm" disabled={!draft.trim() || isSaving} onClick={() => void save()} className="h-8 rounded-full px-4 text-xs font-semibold">
                {isSaving ? 'Saving...' : 'Save address'}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setIsEditing(false)} className="h-8 rounded-full px-3 text-xs">
                Cancel
              </Button>
            </div>
          </div>
        ) : centreAddress ? (
          <>
            <NavigateMenu address={centreAddress}>
              <button type="button" className="block w-full text-left text-sm text-muted-foreground">{centreAddress}</button>
            </NavigateMenu>
            <AddressActions address={centreAddress} className="mt-2" />
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">No address saved for this centre yet.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {onSaveCentreAddress && (
                <Button type="button" variant="outline" size="sm" onClick={startEditing} className="h-8 rounded-full px-3 text-xs font-semibold">
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Add address
                </Button>
              )}
              {searchQuery && (
                <NavigateMenu address={searchQuery}>
                  <Button type="button" variant="outline" size="sm" className="h-8 rounded-full px-3 text-xs font-semibold">
                    <Search className="mr-1.5 h-3.5 w-3.5" /> Search maps
                  </Button>
                </NavigateMenu>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
