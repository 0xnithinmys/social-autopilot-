import { PageHead } from "@/components/PageHead";
import { withUser } from "@/lib/auth";
import { PhotoLibrary } from "@/components/Photos";
import { getBrand } from "@/lib/brand";
import { listPhotos, MAX_PHOTOS } from "@/lib/photos";
import BrandForm from "./BrandForm";

export const metadata = { title: "Brand" };

export default async function BrandPage() {
  return withUser(async () => {
    const [brand, photos] = await Promise.all([getBrand(), listPhotos()]);
    return (
      <>
        <PageHead title="Brand" about="What Kite knows about you, how your posts sound and how they look." />
        <div className="settings">
          <section>
            <div>
              <h2>Your photos</h2>
              <p>Your shop, team, work or products. Kite puts one on a post when it fits, before it looks for a stock photo.</p>
            </div>
            <div className="stack">
              <PhotoLibrary photos={photos} />
              <p className="quiet">
                {photos.length} of {MAX_PHOTOS}. Use photos you are allowed to share, and ask the people in them first.
              </p>
            </div>
          </section>
        </div>
        <BrandForm brand={brand} />
      </>
    );
  });
}
