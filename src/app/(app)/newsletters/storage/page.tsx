import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PhotoReset } from "@/features/newsletter-photos/components/photo-reset";
import { storageUsage } from "@/features/newsletter-units/queries";
import { SortBody } from "@/components/sort-body";

export const metadata = { title: "Storage" };

/** The free plan's file storage allowance (Supabase free tier: 1 GB). */
const ALLOWANCE_BYTES = 1024 ** 3;

const LABELS: Record<string, string> = {
  "unit-photos": "Newsletter photos",
  "handover-files": "Handover files (client emails)",
};

function size(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default async function StoragePage() {
  await requireRolePage("admin");
  const rows = await storageUsage();
  const used = rows.reduce((sum, row) => sum + row.bytes, 0);
  const share = Math.min(100, (used / ALLOWANCE_BYTES) * 100);

  return (
    <>
      <PageHeader
        title="Storage"
        description="Files kept by the tool, against the free plan's 1 GB allowance."
      />
      <Card>
        <CardHeader>
          <CardTitle>
            {size(used)} of {size(ALLOWANCE_BYTES)} used ({share.toFixed(1)}%)
          </CardTitle>
          <CardDescription>
            Photos are shrunk in the browser before upload and stored once; a cycle keeps a
            reference to them, never a copy.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted h-3 w-full overflow-hidden rounded-full" aria-hidden>
            <div
              className={share > 80 ? "bg-destructive h-full" : "bg-primary h-full"}
              style={{ width: `${share}%` }}
            />
          </div>
          {share > 80 ? (
            <p className="text-destructive text-sm">
              Over 80% used. Remove photos no longer needed, or ask the dev team about a paid plan.
            </p>
          ) : null}
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b text-left text-xs">
                <th className="py-2 font-medium">What</th>
                <th className="py-2 text-right font-medium">Files</th>
                <th className="py-2 text-right font-medium">Size</th>
              </tr>
            </thead>
            <SortBody plain>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-muted-foreground py-3">
                    No files stored yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.bucket} className="border-b last:border-0">
                    <td className="py-2">{LABELS[row.bucket] ?? row.bucket}</td>
                    <td className="py-2 text-right tabular-nums">
                      {row.files.toLocaleString("en-GB")}
                    </td>
                    <td className="py-2 text-right tabular-nums">{size(row.bytes)}</td>
                  </tr>
                ))
              )}
            </SortBody>
          </table>
        </CardContent>
      </Card>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Reset the newsletter photos</CardTitle>
          <CardDescription>
            Frees space by removing old photos. The latest photos of each unit stay, as the
            reference for its next update.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PhotoReset />
        </CardContent>
      </Card>
    </>
  );
}
