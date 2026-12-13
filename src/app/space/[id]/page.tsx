import { staticRoomIds } from "@/lib/data/static-rooms";
import { SpaceScreen } from "@/features/viewer/SpaceScreen";

export function generateStaticParams() {
  return staticRoomIds().map((id) => ({ id }));
}

export const dynamicParams = false;

export default async function SpacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SpaceScreen roomId={id} />;
}
