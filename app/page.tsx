"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, useScroll, useTransform } from "framer-motion";

const SculptureScene = dynamic(() => import("@/components/SculptureScene"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 flex items-center justify-center bg-[#0a0a0f]">
      <div className="text-white/50 text-sm tracking-widest uppercase animate-pulse">
        Loading Experience
      </div>
    </div>
  ),
});

export default function Home() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll();
  const [showContent, setShowContent] = useState(false);

  const opacity = useTransform(scrollYProgress, [0.85, 0.95], [0, 1]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = window.scrollY / scrollHeight;
      setShowContent(progress > 0.9);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <main className="relative">
      {/* 3D Scene - Fixed */}
      <SculptureScene />

      {/* Scroll Container */}
      <div ref={scrollContainerRef} className="scroll-container">
        {/* Scroll indicator */}
        <div className="scroll-indicator">
          Scroll to Explore
        </div>
      </div>

      {/* Content Section - appears after scroll */}
      <motion.div
        className="content-section"
        style={{ opacity }}
      >
        <div className="max-w-6xl mx-auto">
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={showContent ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="text-5xl md:text-7xl font-light text-white mb-8 tracking-tight"
          >
            Portfolio
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={showContent ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="text-xl text-white/60 mb-16 max-w-2xl leading-relaxed"
          >
            Where classical art meets cosmic imagination. Exploring the intersection
            of traditional sculpture and digital universes.
          </motion.p>

          {/* Projects Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {projects.map((project, i) => (
              <motion.div
                key={project.title}
                initial={{ opacity: 0, y: 40 }}
                animate={showContent ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.6, delay: 0.3 + i * 0.1 }}
                className="group cursor-pointer"
              >
                <div className="relative aspect-[4/3] bg-white/5 rounded-lg overflow-hidden mb-4 border border-white/10 hover:border-white/20 transition-colors">
                  <div className="absolute inset-0 bg-gradient-to-br from-blue-900/20 to-transparent" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-white/30 text-4xl font-light">{project.number}</span>
                  </div>
                </div>
                <h3 className="text-white text-lg font-medium mb-1 group-hover:text-blue-300 transition-colors">
                  {project.title}
                </h3>
                <p className="text-white/40 text-sm">{project.category}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>
    </main>
  );
}

const projects = [
  { number: "01", title: "Ethereal Forms", category: "3D Art Direction" },
  { number: "02", title: "Cosmic Fragments", category: "Interactive Experience" },
  { number: "03", title: "Marble Dreams", category: "Digital Sculpture" },
  { number: "04", title: "Stellar Motion", category: "Animation" },
  { number: "05", title: "Void Whispers", category: "Sound Design" },
  { number: "06", title: "Nebula Gate", category: "Installation" },
];
