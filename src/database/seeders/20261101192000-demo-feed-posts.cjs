'use strict';

const { QueryTypes } = require('sequelize');
const {
  DEMO_USER_EMAILS,
  fetchUsersByEmail,
  mapByEmail,
} = require('../seed-helpers.cjs');

const TARGET_POST_COUNT = 30;
const FEED_POSTS = [
  {
    user: 'alice@pingup.dev',
    content: 'A slow morning, a good coffee, and a fresh start. What are you working on today?',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Took the long way home and found the best light just before sunset.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Small design detail of the day: a little more whitespace can make everything feel calmer.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'Finally shipped the feature I have been polishing all week. On to the next one!',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Weekend reminder: take the camera, leave the schedule, and see where the day goes.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Trying a warmer color palette for my next project. This one is growing on me.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'Today’s learning: consistency beats a perfect plan. Keep showing up.',
  },
  {
    user: 'bob@pingup.dev',
    content: 'A quiet trail, crisp air, and absolutely no notifications for an hour. Highly recommended.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Made a tiny prototype before writing any code. It saved me from building the wrong thing.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'What is one tool you started using recently that you now recommend to everyone?',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Golden hour never misses. I could spend all evening chasing that last bit of sunlight.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'A good interface should feel obvious after you use it, even if it took a lot of thought to get there.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'Made time for a proper lunch away from my desk. Small reset, noticeably better afternoon.',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Explored a new neighborhood this weekend and found a little bookstore I will definitely revisit.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Collecting examples of thoughtful onboarding flows. Share a favorite if one comes to mind!',
  },
  {
    user: 'alice@pingup.dev',
    content: 'A helpful code review is a conversation, not a scorecard. Grateful for patient teammates.',
  },
  {
    user: 'bob@pingup.dev',
    content: 'The best photos from a trip are usually the moments between the planned stops.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Spent the afternoon organizing my component library. Future me is already thankful.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'Taking a break from the screen and getting outside before the week gets busy.',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Cloudy skies made for surprisingly beautiful colors today.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Accessibility is part of the design, not a finishing touch. Checking keyboard flows today.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'One useful question for a new project: what would make this feel simple for someone seeing it once?',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Found a peaceful spot by the water and stayed until the light disappeared.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'A few rounds of feedback turned a decent layout into something much easier to understand.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'Closing out the week with a clean inbox and a short list for Monday. That is enough.',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Reminder to back up your favorite photos somewhere other than the camera roll.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Trying to make more room for playful experiments between the serious project work.',
  },
  {
    user: 'alice@pingup.dev',
    content: 'Started the day by helping a teammate unblock a problem. Best meeting on my calendar.',
  },
  {
    user: 'bob@pingup.dev',
    content: 'Packed light, took the scenic route, and came back with a full memory card.',
  },
  {
    user: 'carol@pingup.dev',
    content: 'Good design is often a collection of small decisions made with care.',
  },
];

module.exports = {
  async up(queryInterface) {
    const users = await fetchUsersByEmail(queryInterface, DEMO_USER_EMAILS);
    const userIdByEmail = mapByEmail(users);
    const missingUsers = DEMO_USER_EMAILS.filter((email) => !userIdByEmail[email]);
    if (missingUsers.length > 0) {
      throw new Error(
        `Cannot seed feed posts; missing demo users: ${missingUsers.join(', ')}`,
      );
    }

    const userIds = Object.values(userIdByEmail);
    const existingPosts = await queryInterface.sequelize.query(
      `SELECT COUNT(*) AS count FROM posts
       WHERE deleted_at IS NULL AND user_id IN (:userIds)`,
      {
        replacements: { userIds },
        type: QueryTypes.SELECT,
      },
    );
    const currentCount = Number(existingPosts[0].count);
    const postsToCreate = Math.min(
      Math.max(TARGET_POST_COUNT - currentCount, 0),
      FEED_POSTS.length,
    );
    const now = Date.now();

    if (postsToCreate > 0) {
      await queryInterface.bulkInsert(
        'posts',
        FEED_POSTS.slice(0, postsToCreate).map((post, index) => {
          const createdAt = new Date(now - (index + 1) * 60 * 60 * 1000);
          return {
            user_id: userIdByEmail[post.user],
            content: post.content,
            created_at: createdAt,
            updated_at: createdAt,
            deleted_at: null,
          };
        }),
      );
    }

    const targetEmail = process.env.FEED_SEED_EMAIL?.trim().toLowerCase();
    if (!targetEmail) {
      return;
    }

    const [targetUser] = await fetchUsersByEmail(queryInterface, [targetEmail]);
    if (!targetUser) {
      throw new Error(`Cannot seed feed posts; user not found: ${targetEmail}`);
    }

    const [targetPostCount] = await queryInterface.sequelize.query(
      `SELECT COUNT(*) AS count FROM posts
       WHERE deleted_at IS NULL AND user_id = :userId`,
      {
        replacements: { userId: targetUser.id },
        type: QueryTypes.SELECT,
      },
    );
    const targetPostsToCreate = Math.min(
      Math.max(TARGET_POST_COUNT - Number(targetPostCount.count), 0),
      FEED_POSTS.length,
    );

    if (targetPostsToCreate > 0) {
      await queryInterface.bulkInsert(
        'posts',
        FEED_POSTS.slice(0, targetPostsToCreate).map((post, index) => {
          const createdAt = new Date(now - (index + 1) * 60 * 60 * 1000);
          return {
            user_id: targetUser.id,
            content: post.content,
            created_at: createdAt,
            updated_at: createdAt,
            deleted_at: null,
          };
        }),
      );
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('posts', {
      user_id: {
        [Sequelize.Op.in]: await queryInterface.sequelize.query(
          `SELECT id FROM users WHERE email IN (:emails)`,
          {
            replacements: { emails: DEMO_USER_EMAILS },
            type: QueryTypes.SELECT,
            plain: false,
          },
        ).then((users) => users.map((user) => user.id)),
      },
      content: { [Sequelize.Op.in]: FEED_POSTS.map((post) => post.content) },
    });
  },
};
