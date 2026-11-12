import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  KeyPointsForm,
  SurveyLinkForm,
  TemplateForm,
} from "@/features/client-emails/components/templates-form";
import { getKeyPoints, getSurveyLink, getTemplates } from "@/features/client-emails/queries";

export default async function EmailTemplatesPage() {
  await requireRolePage("admin");
  const [templates, keyPoints, surveyLink] = await Promise.all([
    getTemplates(),
    getKeyPoints(),
    getSurveyLink(),
  ]);
  const scopes = Object.keys(keyPoints).sort((a, b) =>
    a === "*" ? -1 : b === "*" ? 1 : a.localeCompare(b),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email templates"
        description="What the welcome and handover emails say. The PM reviews each one in Outlook before sending."
      />
      <Card>
        <CardContent className="grid gap-8 pt-6 lg:grid-cols-2">
          {templates.welcome ? (
            <TemplateForm template={templates.welcome} title="Welcome email" />
          ) : null}
          {templates.handover ? (
            <TemplateForm template={templates.handover} title="Work handover confirmation" />
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Survey link</CardTitle>
        </CardHeader>
        <CardContent>
          <SurveyLinkForm link={surveyLink} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Welcome key points</CardTitle>
          <CardDescription>
            The points the welcome email starts from. &ldquo;*&rdquo; is used for any scope without
            its own list. The PM edits them for each quotation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          {scopes.map((scope) => (
            <KeyPointsForm key={scope} scope={scope} points={keyPoints[scope] ?? []} />
          ))}
          <KeyPointsForm key="new" scope="" points={[]} />
        </CardContent>
      </Card>
    </div>
  );
}
