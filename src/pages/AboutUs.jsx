import HTGlyph from "../components/HTGlyph";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

export default function AboutUs() {
  return (
    <div className="bg-white font-brand">
      <Navbar />

      {/* Hero Section */}
      <section className="w-full flex items-center justify-center bg-white">
        <div className="relative w-full max-w-9xl h-[40vh] min-h-[380px] overflow-hidden shadow-lg">
          {/* Background image */}
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url('/assets/aboutUs.png')" }}
          />
          {/* Dark overlay */}
          <div className="absolute inset-0 bg-black/50" />
          {/* Content */}
          <div className="relative z-10 flex flex-col items-center justify-center h-full px-4 text-center text-white">
            <h1 className="text-3xl md:text-5xl font-bold mb-4">
              Property Intelligence for Everyone
            </h1>
            <p className="text-base md:text-xl max-w-5xl">
              Every property decision made with real intelligence, not guesswork.

            </p>
          </div>
        </div>
      </section>

      {/* Our Mission Section */}
      <section className=" md:py-16 bg-white flex items-center">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-4xl">
            <span className="text-ht-cyan text-sm font-bold uppercase tracking-[0.2em] mb-6 block">
              OUR MISSION
            </span>
            <h2 className="text-[32px] md:text-medium font-bold text-ht-black leading-[1.2] mb-10">
              We help people make better property decisions <br className="hidden md:block" />
              by giving them real answers.
            </h2>
            <div className="space-y-8 text-ht-mid-grey text-lg md:text-xl leading-relaxed max-w-3xl">
              <p>
                Specific to their property. Specific to their situation. Specific to their goals.
              </p>
              <p>
                Not generic advice. Not forum posts from 2019. Actual guidance <br className="hidden md:block" />
                you can act on for buying, owning, or renting out property.
              </p>
              <p>
                We're the assistant who actually knows your property and tells you what you need to know before you need to know it.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* What We Believe Section */}
      <section className="py-12 md:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-2xl font-medium text-ht-black mb-10 text-left">
            What We Believe
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
            {/* Belief 1 */}
            <div className="bg-white p-6 rounded-lg border border-gray-100 border-l-4 border-l-ht-cyan flex flex-col gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <img src="/assets/AboutUs/Vector (5).svg" alt="" className="w-7 h-7 object-contain" />
                <h3 className="text-base text-ht-black">Real Answers Over Easy Answers</h3>
              </div>
              <p className="text-ht-mid-grey text-sm leading-relaxed">
                We don't tell you what you want to hear. We tell you what you need to know.
              </p>
            </div>

            {/* Belief 2 */}
            <div className="bg-white p-6 rounded-lg border border-gray-100 border-l-4 border-l-ht-orange flex flex-col gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <img src="/assets/AboutUs/Vector (1).svg" alt="" className="w-7 h-7 object-contain" />
                <h3 className="text-base text-ht-black">Clarity Over Complexity</h3>
              </div>
              <p className="text-ht-mid-grey text-sm leading-relaxed">
                Property is complicated. Our answers aren't.
              </p>
            </div>

            {/* Belief 3 */}
            <div className="bg-white p-6 rounded-lg border border-gray-100 border-l-4 border-l-ht-purple-light flex flex-col gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <img src="/assets/AboutUs/Vector (2).svg" alt="" className="w-7 h-7 object-contain" />
                <h3 className="text-base text-ht-black">Proactive Over Reactive</h3>
              </div>
              <p className="text-ht-mid-grey text-sm leading-relaxed">
                We tell you what's coming before it becomes a crisis.
              </p>
            </div>

            {/* Belief 4 */}
            <div className="bg-white p-6 rounded-lg border border-gray-100 border-l-4 border-l-ht-green flex flex-col gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <img src="/assets/AboutUs/Vector (6).svg" alt="" className="w-7 h-7 object-contain" />
                <h3 className="text-base text-ht-black">Evidence Over Opinion</h3>
              </div>
              <p className="text-ht-mid-grey text-sm leading-relaxed">
                Our guidance is based on your property's actual data, not guesses.
              </p>
            </div>

            {/* Belief 5 */}
            <div className="bg-white p-6 rounded-lg border border-gray-100 border-l-4 border-l-ht-cyan flex flex-col gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <img src="/assets/AboutUs/Vector.svg" alt="" className="w-7 h-7 object-contain" />
                <h3 className="text-base text-ht-black">Accessible Over Exclusive</h3>
              </div>
              <p className="text-ht-mid-grey text-sm leading-relaxed">
                Good property intelligence shouldn't be only for people who can afford advisors.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How We're Different Section */}
      <section className="py-12 md:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-2xl text-ht-black mb-12 text-left">
            How We're Different
          </h2>
          <div className="space-y-0">
            {/* Row 1 */}
            <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] items-center py-8 border-b border-gray-100">
              <div className="flex flex-col items-start gap-3 mb-6 md:mb-0">
                <div className="w-7 h-7 flex items-center justify-center">
                  <HTGlyph name="home" size={24} className="text-ht-cyan" />
                </div>
                <span className="text-sm font-medium text-ht-black">Specific, not generic</span>
              </div>
              <p className="text-ht-mid-grey text-base leading-relaxed">
                Every answer is about your property, your situation, your data. Not someone else's experience on a forum.
              </p>
            </div>

            {/* Row 2 */}
            <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] items-center py-8 border-b border-gray-100">
              <div className="flex flex-col items-start gap-3 mb-6 md:mb-0">
                <div className="w-7 h-7 flex items-center justify-center">
                  <HTGlyph name="reminder" size={24} className="text-ht-orange" />
                </div>
                <span className="text-sm font-medium text-ht-black">Proactive, not reactive</span>
              </div>
              <p className="text-ht-mid-grey text-base leading-relaxed">
                We tell you what's coming up before you have to ask. The best guidance arrives before the problem does.
              </p>
            </div>

            {/* Row 3 */}
            <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] items-center py-8 border-b border-gray-100">
              <div className="flex flex-col items-start gap-3 mb-6 md:mb-0">
                <div className="w-7 h-7 flex items-center justify-center">
                  <HTGlyph name="source" size={24} className="text-ht-purple-light" />
                </div>
                <span className="text-sm font-medium text-ht-black">Real answers, not opinions</span>
              </div>
              <p className="text-ht-mid-grey text-base leading-relaxed">
                Our guidance is grounded in your property's actual history and data. Not what worked for someone else's house.
              </p>
            </div>

            {/* Row 4 */}
            <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] items-center py-8">
              <div className="flex flex-col items-start gap-3">
                <div className="w-7 h-7 flex items-center justify-center">
                  <HTGlyph name="trend-up" size={24} className="text-ht-green" />
                </div>
                <span className="text-sm font-medium text-ht-black">Gets better over time</span>
              </div>
              <p className="text-ht-mid-grey text-base leading-relaxed">
                The more you use HomeTruth, the more it understands your property. Your records grow, and so does the quality of your guidance.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Why This Matters Section */}
      <section className="py-16 md:py-24 bg-white bg-gray-50">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-2xl font-medium text-ht-black mb-16 text-left">
            Why This Matters
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            <div className="text-center">
              <span className="text-[40px] md:text-[54px] font-bold text-ht-orange leading-none mb-4 block">63%</span>
              <p className="text-ht-mid-grey text-xs md:text-sm leading-relaxed px-2">
                of first-time buyers regret their purchase
              </p>
            </div>
            <div className="text-center">
              <span className="text-[40px] md:text-[54px] font-bold text-ht-cyan leading-none mb-4 block">42%</span>
              <p className="text-ht-mid-grey text-xs md:text-sm leading-relaxed px-2">
                say costs were higher than expected
              </p>
            </div>
            <div className="text-center">
              <span className="text-[40px] md:text-[54px] font-bold text-ht-purple-light leading-none mb-4 block">£40K</span>
              <p className="text-ht-mid-grey text-xs md:text-sm leading-relaxed px-2">
                potential penalties landlords face for non-compliance
              </p>
            </div>
            <div className="text-center">
              <span className="text-[40px] md:text-[54px] font-bold text-ht-green leading-none mb-4 block">37%</span>
              <p className="text-ht-mid-grey text-xs md:text-sm leading-relaxed px-2">
                rise in maintenance costs since 2020
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* New Gradient CTA Section */}
      <section className="w-full bg-ht-gradient-warm py-16 md:py-20 flex flex-col items-center justify-center text-center px-6">
        <h2 className="text-2xl md:text-3xl font-semibold text-white mb-4 tracking-tight">
          Start Making Better Property Decisions
        </h2>
        <p className="text-white/90 text-lg mb-10">
          Free to start. No credit card required.
        </p>

        <button
          className="bg-white text-ht-orange rounded-lg py-3 px-8 text-base font-semibold flex items-center gap-2 cursor-pointer transition-all duration-200 ease-in-out hover:-translate-y-px hover:shadow-lg"
          onClick={() => window.location.href = '/register'}
        >
          Get Started Free
          <HTGlyph name="arrow-right" size={20} />
        </button>
      </section>

      <Footer />
    </div>
  );
}
