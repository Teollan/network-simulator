import NiceModal from '@ebay/nice-modal-react';
import { Editor } from '@netsim/frontend/components/editor/Editor';
import { Toaster } from '@netsim/frontend/components/ui/Toaster';

function App() {
  return (
    <NiceModal.Provider>
      <Editor />

      <Toaster
        position="bottom-right"
        offset={{
          bottom: 64,
          right: 16,
        }}
      />
    </NiceModal.Provider>
  );
}

export default App;
