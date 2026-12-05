"""Add system_settings table

Revision ID: 003_system_settings
Revises: 002_operational_telemetry
Create Date: 2026-12-04 22:50:00.000000

"""
from alembic import op
import sqlalchemy as sa

revision = '003_system_settings'
down_revision = '002_operational_telemetry'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'system_settings',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('simulator_adapter', sa.String(length=50), server_default='REST_BRIDGE', nullable=False),
        sa.Column('simulator_bridge_url', sa.String(length=500), server_default='http://localhost:8000/api/v1', nullable=False),
        sa.Column('telemetry_ingest_enabled', sa.Boolean(), server_default='true', nullable=False),
        sa.Column('sync_mission_coverage', sa.Boolean(), server_default='true', nullable=False),
        sa.Column('robot_heartbeat_timeout_sec', sa.Integer(), server_default='120', nullable=False),
        sa.Column('auto_offline_on_timeout', sa.Boolean(), server_default='false', nullable=False),
        sa.Column('battery_warning_threshold', sa.Integer(), server_default='30', nullable=False),
        sa.Column('battery_critical_threshold', sa.Integer(), server_default='15', nullable=False),
        sa.Column('ollama_base_url', sa.String(length=500), server_default='http://localhost:11434', nullable=False),
        sa.Column('ollama_vision_model', sa.String(length=120), server_default='gemma3:4b', nullable=False),
        sa.Column('ai_analysis_timeout_sec', sa.Integer(), server_default='120', nullable=False),
        sa.Column('ai_min_confidence', sa.Float(), server_default='0.3', nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )


def downgrade():
    op.drop_table('system_settings')
