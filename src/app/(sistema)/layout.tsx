import { Menu } from "@/componentes/menu";
import { exigirLogin } from "@/lib/sessao";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await exigirLogin();
  return <div className="quadro"><Menu /><main>{children}</main></div>;
}
