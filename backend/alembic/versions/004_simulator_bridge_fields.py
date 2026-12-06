"""Add remote simulator bridge fields and robot_pose_history table

Revision ID: 004_simulator_bridge
Revises: 003_system_settings
Create Date: 2026-12-05 10:35:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '004_simulator_bridge'
down_revision = '003_system_settings'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('robots', sa.Column('yaw', sa.Float(), nullable=True))
    op.add_column('robots', sa.Column('front_obstacle_m', sa.Float(), nullable=True))
    op.add_column('robots', sa.Column('sim_state', sa.String(length=100), nullable=True))
    op.add_column('robots', sa.Column('frames_processed', sa.Integer(), nullable=True))

    op.add_column('detections', sa.Column('source_timestamp', sa.DateTime(timezone=True), nullable=True))
    op.add_column('detections', sa.Column('source_frame', sa.Integer(), nullable=True))

    op.add_column(
        'system_settings',
        sa.Column('simulator_poll_interval_sec', sa.Integer(), server_default='3', nullable=False),
    )
    op.add_column(
        'system_settings',
        sa.Column('simulator_stale_timeout_sec', sa.Integer(), server_default='15', nullable=False),
    )
    op.add_column(
        'system_settings',
        sa.Column('simulator_sync_enabled', sa.Boolean(), server_default='true', nullable=False),
    )

    op.create_table(
        'robot_pose_history',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('robot_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('mission_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('x', sa.Float(), nullable=False),
        sa.Column('y', sa.Float(), nullable=False),
        sa.Column('yaw', sa.Float(), nullable=True),
        sa.Column('front_obstacle_m', sa.Float(), nullable=True),
        sa.Column('obstacle_x', sa.Float(), nullable=True),
        sa.Column('obstacle_y', sa.Float(), nullable=True),
        sa.Column('recorded_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['robot_id'], ['robots.id']),
        sa.ForeignKeyConstraint(['mission_id'], ['missions.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_robot_pose_history_robot_id', 'robot_pose_history', ['robot_id'])
    op.create_index('ix_robot_pose_history_recorded_at', 'robot_pose_history', ['recorded_at'])


def downgrade():
    op.drop_index('ix_robot_pose_history_recorded_at', table_name='robot_pose_history')
    op.drop_index('ix_robot_pose_history_robot_id', table_name='robot_pose_history')
    op.drop_table('robot_pose_history')

    op.drop_column('system_settings', 'simulator_sync_enabled')
    op.drop_column('system_settings', 'simulator_stale_timeout_sec')
    op.drop_column('system_settings', 'simulator_poll_interval_sec')

    op.drop_column('detections', 'source_frame')
    op.drop_column('detections', 'source_timestamp')

    op.drop_column('robots', 'frames_processed')
    op.drop_column('robots', 'sim_state')
    op.drop_column('robots', 'front_obstacle_m')
    op.drop_column('robots', 'yaw')
