import { Component } from 'react'
import OfflinePage from '../pages/OfflinePage.jsx'

export default class NavigationBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }

  render() {
    return this.state.failed ? <OfflinePage navigationFailed /> : this.props.children
  }
}
