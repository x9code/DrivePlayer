export default function StartupStatus() {
    return (
        <div className="startup-status" role="status">
            <div className="startup-wave" aria-hidden="true">
                <span /><span /><span /><span /><span />
            </div>
            <span className="startup-label">Loading DrivePlayer</span>
        </div>
    );
}
