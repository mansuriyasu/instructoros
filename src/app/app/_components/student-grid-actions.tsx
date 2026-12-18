'use client';

import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { TileMenuContent, TileMenuItem } from '@/components/ui/tile-menu';
import { ArrowUpDown, MoreVertical } from 'lucide-react';
import { useRouter } from 'next/navigation';


export function StudentGridActions() {
  const router = useRouter();
  
  const handleGoToImportExport = () => {
    router.push('/app/settings?tab=import-export');
  };

  return (
    <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More student options">
            <MoreVertical className="h-5 w-5" />
          </Button>
        </DropdownMenuTrigger>
        <TileMenuContent align="end" title="Students" columns={2}>
          <TileMenuItem tone="amber" onSelect={handleGoToImportExport}>
            <ArrowUpDown strokeWidth={1.75} />
            <span>Import / Export</span>
          </TileMenuItem>
        </TileMenuContent>
      </DropdownMenu>
  );
}
