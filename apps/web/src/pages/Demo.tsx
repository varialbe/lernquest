import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import '../features/demo/demo.css';
import { DemoHeader, DemoSceneBar } from '../features/demo/DemoChrome.tsx';
import { DemoProvider, useDemo } from '../features/demo/DemoProvider.tsx';
import { Scene1Problem } from '../features/demo/scenes/Scene1Problem.tsx';
import { Scene2Product } from '../features/demo/scenes/Scene2Product.tsx';
import { Scene3Quiz } from '../features/demo/scenes/Scene3Quiz.tsx';
import { Scene4KnowledgeGraph } from '../features/demo/scenes/Scene4KnowledgeGraph.tsx';
import { Scene5Playground } from '../features/demo/scenes/Scene5Playground.tsx';
import { Scene6Personalization } from '../features/demo/scenes/Scene6Personalization.tsx';
import { Scene7LiveChallenge } from '../features/demo/scenes/Scene7LiveChallenge.tsx';
import { Scene8Closing } from '../features/demo/scenes/Scene8Closing.tsx';

function DemoStage() {
  const { scene } = useDemo();
  const reduced = Boolean(useReducedMotion());

  const renderScene = () => {
    switch (scene) {
      case 1:
        return <Scene1Problem />;
      case 2:
        return <Scene2Product />;
      case 3:
        return <Scene3Quiz />;
      case 4:
        return <Scene4KnowledgeGraph />;
      case 5:
        return <Scene5Playground />;
      case 6:
        return <Scene6Personalization />;
      case 7:
        return <Scene7LiveChallenge />;
      case 8:
        return <Scene8Closing />;
      default:
        return <Scene1Problem />;
    }
  };

  return (
    <div className="lq-demo-root flex h-dvh flex-col overflow-hidden bg-bg text-ink">
      <DemoHeader />
      <main
        id="demo-stage"
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-2.5 focus:outline-none sm:px-6 lg:px-8"
      >
        <div className="my-auto w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={scene}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: reduced ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              {renderScene()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
      <DemoSceneBar />
    </div>
  );
}

export default function Demo() {
  return (
    <DemoProvider>
      <DemoStage />
    </DemoProvider>
  );
}
