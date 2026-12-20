import CustomGameEditor from "../../CustomGameEditor";

export default function EditCustomGamePage({ params }: { params: { id: string } }) {
  return <CustomGameEditor gameId={params.id} />;
}
