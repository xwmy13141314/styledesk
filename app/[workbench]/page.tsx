import { notFound } from "next/navigation";
import { Uploader } from "@/components/Uploader";
import { isWorkbenchId } from "@/lib/workbenches";

export default async function WorkbenchPage({
  params,
}: {
  params: Promise<{ workbench: string }>;
}) {
  const { workbench } = await params;
  if (!isWorkbenchId(workbench)) notFound();
  return <Uploader workbench={workbench} />;
}
