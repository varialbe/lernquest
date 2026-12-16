import { JavaLab } from '../features/javalab/JavaLab.tsx';

export default function LabJava({ publicPage = false }: { publicPage?: boolean }) {
  return <JavaLab publicPage={publicPage} />;
}
