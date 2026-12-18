import { Clock } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Card, CardContent } from "@/components/ui/card";

export interface ComingSoonStateProps {
  title?: string;
  description?: string;
}

/** Honest placeholder shown in real backend mode for modules without backend endpoints yet. */
export function ComingSoonState({
  title = "Coming soon",
  description = "This section is not backed by the placement server yet and will open in an upcoming release.",
}: ComingSoonStateProps) {
  return (
    <Card>
      <CardContent className="pt-6">
        <EmptyState icon={Clock} title={title} description={description} />
      </CardContent>
    </Card>
  );
}
