import { AppError } from "@utils/AppError";
import postRepository from "@modules/posts/post.repository";
import type { Cursor } from "@utils/pagination";
import type { ProfilePostTab } from "@modules/posts/post.types";
import { publishFeedEvent } from "@modules/posts/feed-events";
import userRepository from "@modules/users/user.repository";
import connectionRepository from "@modules/connections/connection.repository";

const notFound = () => new AppError(404, "Post not found");

// a helper function to assert that a post exists before performing operations on it
const assertPostExists = async (id: number) => {
  if (!(await postRepository.postExists(id))) throw notFound();
};

const postService = {
  getFeed: (limit: number, cursor: Cursor | null, userId: number) =>
    postRepository.getPosts(limit, cursor, userId),

  getProfilePosts: async (
    profileId: number,
    viewerId: number,
    tab: ProfilePostTab,
    limit: number,
    cursor: Cursor | null,
  ) => {
    const profile = await userRepository.findActiveById(profileId);
    if (!profile) {
      throw new AppError(404, "User not found");
    }
    if (
      profile.isPrivate &&
      profileId !== viewerId &&
      !(await connectionRepository.isAcceptedFollower(viewerId, profileId))
    ) {
      throw new AppError(403, "This profile is private");
    }
    return postRepository.getPosts(limit, cursor, viewerId, {
      userId: profileId,
      tab,
    });
  },

  createPost: (
    content: string | null | undefined,
    userId: number,
    uploadIds?: number[],
  ) =>
    postRepository
      .createPost(content, userId, uploadIds)
      .then((post) => {
        publishFeedEvent({
          type: "post.created",
          data: { postId: post.id, userId },
        });
        return post;
      }),

  getPostDetails: async (id: number, userId: number) => {
    const post = await postRepository.getPostDetails(id, userId);
    if (!post) throw notFound();
    return post;
  },

  updatePost: async (id: number, userId: number, content: string) => {
    const post = await postRepository.updatePost(id, userId, content);
    if (!post) {
      if (await postRepository.postExists(id)) {
        throw new AppError(403, "You cannot update this post");
      }
      throw notFound();
    }
    publishFeedEvent({
      type: "post.updated",
      data: {
        postId: id,
        userId,
        content: post.content,
        updatedAt: post.updatedAt.toISOString(),
      },
    });
    return post;
  },

  deletePost: async (id: number, userId: number) => {
    const deleted = await postRepository.deletePost(id, userId);
    if (!deleted) {
      if (await postRepository.postExists(id)) {
        throw new AppError(403, "You cannot delete this post");
      }
      throw notFound();
    }
    publishFeedEvent({ type: "post.deleted", data: { postId: id, userId } });
    return { deleted: true };
  },

  likePost: async (id: number, userId: number) => {
    await assertPostExists(id);
    const { like, created } = await postRepository.likePost(id, userId);
    if (created) {
      publishFeedEvent({ type: "post.liked", data: { postId: id, userId } });
    }
    return like;
  },

  unlikePost: async (id: number, userId: number) => {
    await assertPostExists(id);
    const unliked = await postRepository.unlikePost(id, userId);
    if (unliked) {
      publishFeedEvent({ type: "post.unliked", data: { postId: id, userId } });
    }
    return unliked;
  },

  getPostLikes: async (id: number) => {
    // Check if the post exists before fetching likes
    await assertPostExists(id);
    // Fetch the likes for the post
    return postRepository.getPostLikes(id);
  },

  addComment: async (id: number, userId: number, content: string) => {
    // Check if the post exists before adding a comment
    await assertPostExists(id);
    // Add the comment to the post
    const comment = await postRepository.addComment(id, userId, content);
    publishFeedEvent({
      type: "comment.created",
      data: {
        postId: id,
        comment: {
          id: comment.id,
          userId: comment.userId,
          content: comment.content,
          createdAt: comment.createdAt.toISOString(),
          updatedAt: comment.updatedAt.toISOString(),
        },
      },
    });
    return comment;
  },

  deleteComment: async (id: number, commentId: number, userId: number) => {
    const deleted = await postRepository.deleteComment(id, commentId, userId);
    if (!deleted) throw new AppError(404, "Comment not found");
    publishFeedEvent({
      type: "comment.deleted",
      data: { postId: id, commentId },
    });
    return { deleted: true };
  },

  getComments: async (id: number) => {
    await assertPostExists(id);
    return postRepository.getComments(id);
  },

  updateComment: async (
    id: number,
    commentId: number,
    userId: number,
    content: string,
  ) => {
    const comment = await postRepository.updateComment(
      id,
      commentId,
      userId,
      content,
    );
    if (!comment) throw new AppError(404, "Comment not found");
    publishFeedEvent({
      type: "comment.updated",
      data: {
        postId: id,
        commentId,
        content: comment.content,
        updatedAt: comment.updatedAt.toISOString(),
      },
    });
    return comment;
  },
};

export default postService;
