import { staticRoomIds } from "@/lib/data/static-rooms";
import { SpaceScreen } from "@/features/viewer/SpaceScreen";

export function generateStaticParams() {
  return staticRoomIds().map((id) => ({ id }));
}

export const dynamicParams = false;

export default async function SpacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  await searchParams;
  return <SpaceScreen roomId={id} />;
}
