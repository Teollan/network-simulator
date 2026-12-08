import { Editor } from '@netsim/frontend/components/editor/Editor';
import { Toaster } from '@netsim/frontend/components/ui/Toaster';

function App() {
  return (
    <>
      <Editor />

      <Toaster
        position="bottom-right"
        offset={{
          bottom: 64,
          right: 16,
        }}
      />
    </>
  );
}

export default App;
