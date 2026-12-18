import { TpoStudentProfileView } from "@/features/tpo/components/TpoStudentProfileView";

export default async function AdminStudentProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ regNo: string }>;
  searchParams: Promise<{ requestId?: string }>;
}) {
  const { regNo } = await params;
  const { requestId } = await searchParams;
  return (
    <TpoStudentProfileView
      regNo={regNo}
      requestId={requestId ? Number(requestId) : undefined}
    />
  );
}
