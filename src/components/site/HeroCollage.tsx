import picnicImg from "@/assets/everyday/picnic.jpg";
import dateImg from "@/assets/everyday/date.jpg";
import puppyImg from "@/assets/everyday/puppy.jpg";

/** The home hero's polaroid collage and its honesty note (decorative, shared by the visitor and returning-customer homes). */
export function HeroCollage() {
  return (
    <>
      <div className="pp-collage" aria-hidden="true">
        <figure
          className="pp-polaroid"
          style={{ width: "52%", height: "76%", left: "2%", top: "3%", rotate: "-4deg" }}
        >
          <span className="pp-tape" />
          <img src={picnicImg} alt="" width={1024} height={1280} />
          <span>sunday picnic</span>
        </figure>
        <figure
          className="pp-polaroid"
          style={{ width: "44%", height: "46%", right: "2%", top: "0%", rotate: "6deg" }}
        >
          <img src={dateImg} alt="" width={1024} height={1024} loading="lazy" />
          <span>coffee date</span>
        </figure>
        <figure
          className="pp-polaroid"
          style={{
            width: "40%",
            height: "44%",
            right: "3%",
            bottom: "0%",
            rotate: "-3deg",
          }}
        >
          <img src={puppyImg} alt="" width={1024} height={1024} loading="lazy" />
          <span>first puddle!</span>
        </figure>
      </div>
      <p className="pp-collage-note">
        Illustrative images only. They are not photos of real dogs, people or completed adventures.
      </p>
    </>
  );
}
