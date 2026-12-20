import CustomGameEditor from "../CustomGameEditor";

export default function CreateFromTemplatePage({ params }: { params: { template: string } }) {
  return <CustomGameEditor template={params.template} />;
}
