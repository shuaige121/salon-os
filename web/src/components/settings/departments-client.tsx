'use client';

import { useState } from 'react';
import { Building, Edit2, Check, X, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { DepartmentRow } from '@/lib/fixtures/settings';

interface Props {
  departments: DepartmentRow[];
}

export function DepartmentsClient({ departments: initial }: Props) {
  const [departments, setDepartments] = useState(initial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const save = (id: string) => {
    setDepartments((prev) => prev.map((d) => (d.id === id ? { ...d, name: draftName } : d)));
    setEditingId(null);
  };

  return (
    <div className="space-y-3">
      {departments.map((dept) => {
        const isEditing = editingId === dept.id;
        return (
          <Card key={dept.id} className="rounded-lg border shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Building className="size-4 text-primary" aria-hidden />
                  {isEditing ? (
                    <Input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="h-7 w-40 rounded-sm text-sm"
                      autoFocus
                    />
                  ) : (
                    <p className="font-medium text-foreground">{dept.name}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isEditing ? (
                    <>
                      <Button size="icon" variant="ghost" className="size-7" onClick={() => save(dept.id)}>
                        <Check className="size-3.5 text-success" />
                      </Button>
                      <Button size="icon" variant="ghost" className="size-7" onClick={() => setEditingId(null)}>
                        <X className="size-3.5 text-destructive" />
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      onClick={() => { setEditingId(dept.id); setDraftName(dept.name); }}
                    >
                      <Edit2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {dept.roles.map((role) => (
                  <Badge key={role} variant="outline" className="text-xs">{role}</Badge>
                ))}
                <Button variant="ghost" size="icon" className="size-5" title="添加职位">
                  <Plus className="size-3" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
