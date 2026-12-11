import { useState, type FC } from 'react';
import { useRoomStore } from '../../store/roomStore';
import { ChatDrawer } from './ChatDrawer';
import { ControlDock } from './ControlDock';
import { ScreenShareModal } from './ScreenShareModal';
import { ServerSidebar } from './ServerSidebar';
import { SettingsModal } from './SettingsModal';
import { StageArea } from './StageArea';

export const RoomView: FC = () => {
  const { room, socketId, activeView, chatOpen, theaterMode, toast, setChatOpen, openVoiceView } =
    useRoomStore();
  const [screenModalOpen, setScreenModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  if (!room) return null;
  const me = room.participants.find((p) => p.socketId === socketId);

  const textChannels = room.textChannels ?? [{ id: 'text-geral', name: 'geral' }];
  const activeTextChannel =
    activeView.kind === 'text'
      ? (textChannels.find((c) => c.id === activeView.channelId) ?? textChannels[0]!)
      : null;

  const activeVoiceChannel =
    room.channels.find((c) => c.id === me?.channelId) ?? room.channels[0] ?? null;
  const voiceChatId = activeVoiceChannel?.id ?? 'main';
  const voiceChatTitle = activeVoiceChannel?.name ?? 'Sala Principal';

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#141022] text-[#F7F3FF]">
      {/* Responsive Hybrid Workspace:
          - Desktop (>=1280px): Sidebar + Center (Text Channel OR Voice Stage) + Voice Call Chat drawer
          - Tablet (768px-1279px): Sidebar + Center, Voice Call Chat slides over cleanly
          - Mobile (<768px): Center + slide-over Sidebar & Call Chat */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Tablet & Desktop Persistent Sidebar (hidden in Theater Mode) */}
        {!theaterMode && (
          <div className="hidden md:flex">
            <ServerSidebar onOpenSettings={() => setSettingsOpen(true)} />
          </div>
        )}

        {/* Mobile Slide-Over Sidebar */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <ServerSidebar
              onOpenSettings={() => {
                setMobileSidebarOpen(false);
                setSettingsOpen(true);
              }}
              onCloseDrawer={() => setMobileSidebarOpen(false)}
            />
            <div
              onClick={() => setMobileSidebarOpen(false)}
              className="flex-1 bg-[#0B0814]/70"
            />
          </div>
        )}

        {/* Center Workspace: Either full Discord Text Channel (#geral, etc.) OR Voice/Video Stage */}
        {activeTextChannel ? (
          <ChatDrawer
            variant="full"
            channelId={activeTextChannel.id}
            channelTitle={activeTextChannel.name}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            onReturnToVoice={openVoiceView}
            activeVoiceChannelName={me?.channelId ? activeVoiceChannel?.name : null}
          />
        ) : (
          <>
            <StageArea
              onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
              onOpenScreenShareModal={() => setScreenModalOpen(true)}
            />

            {/* Desktop Side-by-Side Call Chat Drawer (>=1280px) */}
            {chatOpen && !theaterMode && (
              <div className="hidden xl:flex">
                <ChatDrawer
                  variant="drawer"
                  channelId={voiceChatId}
                  channelTitle={voiceChatTitle}
                  onClose={() => setChatOpen(false)}
                />
              </div>
            )}

            {/* Tablet & Mobile Slide-Over Call Chat Drawer (<1280px, or when in Theater Mode) */}
            {chatOpen && (
              <div
                className={`fixed inset-0 z-40 flex justify-end ${theaterMode ? '' : 'xl:hidden'}`}
              >
                <div
                  onClick={() => setChatOpen(false)}
                  className="flex-1 bg-[#0B0814]/65"
                />
                <ChatDrawer
                  variant="drawer"
                  channelId={voiceChatId}
                  channelTitle={voiceChatTitle}
                  onClose={() => setChatOpen(false)}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Control Dock (always available even while browsing #geral so you control mic/cam/screen!) */}
      <ControlDock
        onOpenScreenShare={() => setScreenModalOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Modals */}
      {screenModalOpen && (
        <ScreenShareModal
          isAlreadySharing={Boolean(me?.media.screenSharing)}
          onClose={() => setScreenModalOpen(false)}
        />
      )}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="pixel-box pointer-events-none fixed bottom-22 left-1/2 z-50 -translate-x-1/2 bg-[#231B3E] px-4 py-2 text-xs font-semibold text-[#F7F3FF]"
        >
          {toast}
        </div>
      )}
    </div>
  );
};
