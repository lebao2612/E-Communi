import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import images from '../../assets/images';
import { useAuth } from '../../contexts/AuthContext';
import { useStoryStore } from '../../stores/storyStore';
import { toast } from '../../stores/toastStore';
import CreateStoryModal from './CreateStoryModal';
import StoryViewerModal from './StoryViewerModal';
import './Stories.scss';

const StoriesBar: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const storyGroups = useStoryStore((state) => state.storyGroups);
  const isLoading = useStoryStore((state) => state.isLoading);
  const fetchStoryFeed = useStoryStore((state) => state.fetchStoryFeed);
  const prependOwnStory = useStoryStore((state) => state.prependOwnStory);
  const markStoryViewed = useStoryStore((state) => state.markStoryViewed);
  const reactToStory = useStoryStore((state) => state.reactToStory);
  const deleteStory = useStoryStore((state) => state.deleteStory);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [viewerTarget, setViewerTarget] = useState<{
    groupIdx: number;
    storyIdx: number;
  } | null>(null);
  const hasFetchedFeedRef = useRef(false);

  useEffect(() => {
    if (!user?._id) return;
    void fetchStoryFeed().finally(() => {
      hasFetchedFeedRef.current = true;
    });
  }, [user?._id, fetchStoryFeed]);

  // Auto-open story when clicking a story_react notification (/?openStory=<storyId>)
  useEffect(() => {
    const openStoryId = new URLSearchParams(location.search).get('openStory');
    if (!openStoryId || isLoading) return;

    for (let gIdx = 0; gIdx < storyGroups.length; gIdx += 1) {
      const sIdx = storyGroups[gIdx].stories.findIndex((s) => s._id === openStoryId);
      if (sIdx >= 0) {
        queueMicrotask(() => {
          setViewerTarget({ groupIdx: gIdx, storyIdx: sIdx });
        });
        navigate('/', { replace: true });
        return;
      }
    }

    if (hasFetchedFeedRef.current) {
      toast.info('Tin 24h này đã hết hạn hoặc bị xóa.');
      navigate('/', { replace: true });
    }
  }, [location.search, storyGroups, isLoading, navigate]);

  if (!user) return null;

  const openGroup = (groupIdx: number) => {
    const group = storyGroups[groupIdx];
    if (!group || group.stories.length === 0) return;
    const firstUnseen = group.stories.findIndex((s) => !s.viewedByMe);
    setViewerTarget({ groupIdx, storyIdx: firstUnseen >= 0 ? firstUnseen : 0 });
  };

  return (
    <div className="storiesBarCard">
      <div className="storiesScrollRow">
        <button
          type="button"
          className="storyTile createStoryTile"
          onClick={() => setIsCreateOpen(true)}
        >
          <div className="storyRing createRing">
            <img src={user.avatar || images.avaFriend} alt="Tạo tin" />
            <span className="createStoryPlus">
              <i className="fa-solid fa-plus" />
            </span>
          </div>
          <span className="storyTileLabel">Tạo tin</span>
        </button>

        {storyGroups.map((group, idx) => (
          <button
            key={group.author._id}
            type="button"
            className="storyTile"
            onClick={() => openGroup(idx)}
          >
            <div className={`storyRing ${group.hasUnseen ? 'unseen' : 'seen'}`}>
              <img
                src={group.author.avatar || images.avaFriend}
                alt={group.author.fullname}
              />
              {group.stories.length > 1 && (
                <span className="storyCountPill">{group.stories.length}</span>
              )}
            </div>
            <span className="storyTileLabel">
              {group.isOwn ? 'Tin của bạn' : group.author.fullname}
            </span>
          </button>
        ))}
      </div>

      <CreateStoryModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(story) => prependOwnStory(story)}
      />

      {viewerTarget && storyGroups.length > 0 && (
        <StoryViewerModal
          groups={storyGroups}
          initialGroupIndex={viewerTarget.groupIdx}
          initialStoryIndex={viewerTarget.storyIdx}
          currentUserId={user._id}
          onClose={() => setViewerTarget(null)}
          onMarkViewed={markStoryViewed}
          onReact={reactToStory}
          onDelete={deleteStory}
        />
      )}
    </div>
  );
};

export default StoriesBar;
