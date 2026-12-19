import React, { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Post from "../../components/Post/Post";
import PostSkeleton from "../../components/PostSkeleton/PostSkeleton";
import VerifiedBadge from "../../components/VerifiedBadge/VerifiedBadge";
import useDebounce from "../../hooks/useDebounce";
import { useAuth } from "../../contexts/AuthContext";
import { useSearchStore } from "../../stores/searchStore";
import images from "../../assets/images";
import "./Search.scss";

const Search = () => {
    const { user: currentUser } = useAuth();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const initialQuery = searchParams.get("q") || "";

    const searchTerm = useSearchStore((state) => state.query);
    const activeTab = useSearchStore((state) => state.activeTab);
    const users = useSearchStore((state) => state.users);
    const posts = useSearchStore((state) => state.posts);
    const hashtags = useSearchStore((state) => state.hashtags);
    const loading = useSearchStore((state) => state.loading);
    const recentSearches = useSearchStore((state) => state.recentSearches);
    const setQuery = useSearchStore((state) => state.setQuery);
    const setActiveTab = useSearchStore((state) => state.setActiveTab);
    const fetchAllResults = useSearchStore((state) => state.fetchAllResults);
    const clearResults = useSearchStore((state) => state.clearResults);
    const addRecentSearch = useSearchStore((state) => state.addRecentSearch);
    const removeRecentSearch = useSearchStore((state) => state.removeRecentSearch);
    const clearRecentSearches = useSearchStore((state) => state.clearRecentSearches);

    useEffect(() => {
        const query = searchParams.get("q");
        if (query !== null && query !== searchTerm) {
            setQuery(query);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams]);

    useEffect(() => {
        if (initialQuery && initialQuery !== searchTerm) {
            setQuery(initialQuery);
        }
    }, [initialQuery, searchTerm, setQuery]);

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setQuery(value);

        if (value.trim()) {
            setSearchParams({ q: value });
        } else {
            setSearchParams({});
        }
    };

    const handleSelectRecent = (term: string) => {
        setQuery(term);
        setSearchParams({ q: term });
    };

    const debouncedSearchTerm = useDebounce(searchTerm, 350);

    useEffect(() => {
        if (!debouncedSearchTerm.trim()) {
            clearResults();
            return;
        }

        addRecentSearch(debouncedSearchTerm);
        void fetchAllResults(debouncedSearchTerm);
    }, [debouncedSearchTerm, fetchAllResults, clearResults, addRecentSearch]);

    return (
        <div className="search-page-container">
            <div className="search-header">
                <div className="search-input-wrap">
                    <i className="fa-solid fa-magnifying-glass search-leading-icon" aria-hidden="true" />
                    <input
                        type="text"
                        className="search-input"
                        placeholder="Tìm kiếm người dùng, bài viết hoặc #hashtag..."
                        value={searchTerm}
                        onChange={handleSearchChange}
                        autoFocus
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            className="search-clear-btn"
                            aria-label="Xóa từ khóa tìm kiếm"
                            onClick={() => {
                                setQuery("");
                                setSearchParams({});
                                clearResults();
                            }}
                        >
                            ×
                        </button>
                    )}
                </div>
            </div>

            <div className="search-tabs">
                <button
                    type="button"
                    className={`tab-btn ${activeTab === "users" ? "active" : ""}`}
                    onClick={() => setActiveTab("users")}
                >
                    <i className="fa-solid fa-users" aria-hidden="true" />
                    <span>Người dùng</span>
                    {debouncedSearchTerm && <span className="tab-count">{users.length}</span>}
                </button>
                <button
                    type="button"
                    className={`tab-btn ${activeTab === "posts" ? "active" : ""}`}
                    onClick={() => setActiveTab("posts")}
                >
                    <i className="fa-regular fa-newspaper" aria-hidden="true" />
                    <span>Bài viết</span>
                    {debouncedSearchTerm && <span className="tab-count">{posts.length}</span>}
                </button>
                <button
                    type="button"
                    className={`tab-btn ${activeTab === "hashtags" ? "active" : ""}`}
                    onClick={() => setActiveTab("hashtags")}
                >
                    <i className="fa-solid fa-hashtag" aria-hidden="true" />
                    <span>Chủ đề</span>
                    {debouncedSearchTerm && <span className="tab-count">{hashtags.length}</span>}
                </button>
            </div>

            <div className="search-results">
                {loading && <PostSkeleton count={2} />}

                {!loading && debouncedSearchTerm && (
                    <>
                        {activeTab === "users" && (
                            <div className="users-list">
                                {users.length === 0 ? (
                                    <div className="no-results">
                                        <i className="fa-solid fa-user-slash" aria-hidden="true" />
                                        <p>Không tìm thấy người dùng nào cho "{debouncedSearchTerm}"</p>
                                    </div>
                                ) : (
                                    users.map((user) => (
                                        <div
                                            key={user._id}
                                            className="user-card"
                                            onClick={() => navigate(`/${user.username}`)}
                                        >
                                            <img
                                                src={user.avatar || images.avatar}
                                                alt={user.username}
                                                className="user-avatar"
                                            />
                                            <div className="user-info">
                                                <Link
                                                    to={`/${user.username}`}
                                                    className="user-name"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    {user.fullname}
                                                    <VerifiedBadge verified={user.isVerifiedBadge} size="sm" />
                                                </Link>
                                                <p className="user-username">@{user.username}</p>
                                                {user.bio && <p className="user-bio">{user.bio}</p>}
                                            </div>
                                            <button
                                                type="button"
                                                className="follow-btn"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    navigate(`/${user.username}`);
                                                }}
                                            >
                                                Xem trang
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}

                        {activeTab === "posts" && (
                            <div className="posts-list">
                                {posts.length === 0 ? (
                                    <div className="no-results">
                                        <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                        <p>Không tìm thấy bài viết nào cho "{debouncedSearchTerm}"</p>
                                    </div>
                                ) : (
                                    posts.map((post) => (
                                        <Post
                                            key={post._id}
                                            post={post}
                                            currentUserAvatar={currentUser?.avatar}
                                        />
                                    ))
                                )}
                            </div>
                        )}

                        {activeTab === "hashtags" && (
                            <div className="hashtags-list">
                                {hashtags.length === 0 ? (
                                    <div className="no-results">
                                        <i className="fa-solid fa-hashtag" aria-hidden="true" />
                                        <p>Không tìm thấy chủ đề nào cho "{debouncedSearchTerm}"</p>
                                    </div>
                                ) : (
                                    hashtags.map((item) => (
                                        <button
                                            key={item.tag}
                                            type="button"
                                            className="hashtag-result-card"
                                            onClick={() => navigate(`/hashtag/${encodeURIComponent(item.tag)}`)}
                                        >
                                            <div className="hashtag-icon-wrap">
                                                <i className="fa-solid fa-hashtag" aria-hidden="true" />
                                            </div>
                                            <div className="hashtag-meta">
                                                <strong>#{item.tag}</strong>
                                                <span>{item.count} bài viết công khai</span>
                                            </div>
                                            <i className="fa-solid fa-chevron-right hashtag-arrow" aria-hidden="true" />
                                        </button>
                                    ))
                                )}
                            </div>
                        )}
                    </>
                )}

                {!loading && !debouncedSearchTerm && (
                    <div className="search-empty-state">
                        {recentSearches.length > 0 ? (
                            <div className="recent-searches-box">
                                <div className="recent-header">
                                    <span>
                                        <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> Tìm kiếm gần đây
                                    </span>
                                    <button type="button" onClick={clearRecentSearches}>
                                        Xóa tất cả
                                    </button>
                                </div>
                                <div className="recent-chips">
                                    {recentSearches.map((item) => (
                                        <div className="recent-chip" key={item}>
                                            <button
                                                type="button"
                                                className="recent-chip-label"
                                                onClick={() => handleSelectRecent(item)}
                                            >
                                                {item}
                                            </button>
                                            <button
                                                type="button"
                                                className="recent-chip-remove"
                                                aria-label={`Xóa "${item}"`}
                                                onClick={() => removeRecentSearch(item)}
                                            >
                                                ×
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                <i className="fa-solid fa-magnifying-glass empty-search-icon" aria-hidden="true" />
                                <p>Nhập tên người dùng, từ khóa bài viết hoặc #hashtag để bắt đầu tìm kiếm.</p>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default Search;
