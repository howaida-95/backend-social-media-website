'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'location', {
      type: Sequelize.STRING(120),
      allowNull: true,
    });
    await queryInterface.addColumn('users', 'is_private', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
    await queryInterface.addColumn('connections', 'status', {
      type: Sequelize.ENUM('pending', 'accepted'),
      allowNull: false,
      defaultValue: 'accepted',
    });
    await queryInterface.addIndex('connections', ['follower_id', 'status'], {
      name: 'connections_follower_status_idx',
    });
    await queryInterface.addIndex('connections', ['following_id', 'status'], {
      name: 'connections_following_status_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      'connections',
      'connections_following_status_idx',
    );
    await queryInterface.removeIndex(
      'connections',
      'connections_follower_status_idx',
    );
    await queryInterface.removeColumn('connections', 'status');
    await queryInterface.removeColumn('users', 'is_private');
    await queryInterface.removeColumn('users', 'location');
  },
};
