import { Nav } from "@/components/nav";
import { Welcome } from "@/components/welcome";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col max-md:flex-col-reverse">
      <Nav />
      <main className="mx-auto w-full max-w-6xl px-4 md:px-6">{children}</main>
      <Welcome />
    </div>
  );
}
